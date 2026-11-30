---------------------------- MODULE ClaimArchive ----------------------------
(***************************************************************************)
(* Link requests and reviewer decisions racing an owner's archive/restore  *)
(* of one asset, at PostgreSQL READ COMMITTED (the API sets no isolation   *)
(* level). Each action below is one SQL statement or one commit in         *)
(* apps/api/src/proptech_api/asset/{requests,admin,router}.py; the comment *)
(* on each action names the function and statement. SKILL:                 *)
(* .claude/skills/verify-claim-archive/SKILL.md                            *)
(*                                                                         *)
(* Modelling rules (READ COMMITTED):                                       *)
(*  - a plain SELECT sees only committed rows, so a write that no other    *)
(*    transaction can read before commit is folded into its commit step;   *)
(*  - SELECT ... FOR UPDATE / UPDATE take the row lock and wait for it;    *)
(*  - the unique index asset_relationship_live_once makes a second live    *)
(*    insert with the same key fail at commit (key: see UniqueLivePerParty).*)
(*  - the two requests may come from two accounts representing one party   *)
(*    (a company); one account's requests cannot overlap in the code, so   *)
(*    the model over-approximates that case, which is safe.                *)
(***************************************************************************)
EXTENDS Naturals, FiniteSets

CONSTANTS
    MaxToggles,      \* bound on archive/restore calls by the owner
    LockAssetOnJoin, \* TRUE = the code since WP-0073: require_active (used by
                     \* decide_claim) and request_link's insert transaction read
                     \* asset.status FOR SHARE. FALSE = plain SELECT, as before.
    UniqueLivePerParty \* TRUE = the code since WP-0074: the live index key is
                     \* (asset, party). FALSE = (asset, party, role), as before.
                     \* Both FALSE (variant "old") shows the check catches the races.

\* Two link requests from the same party for the same deed, with different
\* roles (POST /asset-claims, ClaimRequestIn.my_role).
Reqs   == {"r1", "r2"}
RoleOf == [r \in Reqs |-> IF r = "r1" THEN "CO_OWNER" ELSE "BORROWER"]
Live   == {"REQUESTED", "CLAIMED", "VERIFIED"}   \* request_link's ALREADY_LINKED set
None   == "none"

VARIABLES
    asset,        \* committed asset.asset.status: "ACTIVE" | "ARCHIVED"
    assetLock,    \* holder of the FOR UPDATE row lock on asset.asset, or None
    assetShare,   \* holders of FOR SHARE locks on asset.asset (fix only)
    ownerPc, ownerTo, toggles,
    rel,          \* committed asset.party_relationship.status per request
    relLock,      \* holder of the row lock on each relationship, or None
    reqPc,        \* request_link progress per request
    revPc, revDecision,  \* decide_claim progress per relationship
    joinedArchived,      \* history: a VERIFIED decision committed on an ARCHIVED asset
    requestedArchived    \* history: a REQUESTED row committed on an ARCHIVED asset

vars == <<asset, assetLock, assetShare, ownerPc, ownerTo, toggles, rel, relLock,
          reqPc, revPc, revDecision, joinedArchived, requestedArchived>>

Init ==
    /\ asset = "ACTIVE" /\ assetLock = None /\ assetShare = {}
    /\ ownerPc = "idle" /\ ownerTo = None /\ toggles = 0
    /\ rel = [r \in Reqs |-> "NONE"] /\ relLock = [r \in Reqs |-> None]
    /\ reqPc = [r \in Reqs |-> "start"]
    /\ revPc = [r \in Reqs |-> "wait"] /\ revDecision = [r \in Reqs |-> None]
    /\ joinedArchived = FALSE /\ requestedArchived = FALSE

-----------------------------------------------------------------------------
(* Owner: archive_asset / restore_asset -> router.py _set_status.          *)

\* SELECT status, record_version FROM asset.asset ... FOR UPDATE; then
\* "if row.status == to: 409". FOR UPDATE waits for FOR SHARE holders too.
OwnerLock(to) ==
    /\ ownerPc = "idle" /\ toggles < MaxToggles
    /\ assetLock = None /\ assetShare = {}
    /\ toggles' = toggles + 1
    /\ IF asset = to
         THEN UNCHANGED <<assetLock, ownerPc, ownerTo>>          \* 409, rollback
         ELSE /\ assetLock' = "owner" /\ ownerPc' = "locked" /\ ownerTo' = to
    /\ UNCHANGED <<asset, assetShare, rel, relLock, reqPc, revPc, revDecision,
                   joinedArchived, requestedArchived>>

\* UPDATE asset.asset SET status = :s ...; audit; commit.
OwnerCommit ==
    /\ ownerPc = "locked"
    /\ asset' = ownerTo /\ assetLock' = None /\ ownerPc' = "idle" /\ ownerTo' = None
    /\ UNCHANGED <<assetShare, toggles, rel, relLock, reqPc, revPc, revDecision,
                   joinedArchived, requestedArchived>>

-----------------------------------------------------------------------------
(* Requester: requests.py request_link and withdraw_request.               *)

\* Transaction 1: the match SELECT on land_title/asset_parcel/asset (plain
\* read); archived -> 409 TITLE_ARCHIVED; audit; commit.
ReqMatch(r) ==
    /\ reqPc[r] = "start"
    /\ reqPc' = [reqPc EXCEPT ![r] = IF asset = "ARCHIVED" THEN "done" ELSE "matched"]
    /\ UNCHANGED <<asset, assetLock, assetShare, ownerPc, ownerTo, toggles, rel, relLock,
                   revPc, revDecision, joinedArchived, requestedArchived>>

\* Transaction 2 begins: SELECT status FROM asset.asset ... FOR SHARE (waits
\* for the owner's FOR UPDATE) -> 409 TITLE_ARCHIVED. Absent before WP-0073.
ReqBegin(r) ==
    /\ reqPc[r] = "matched"
    /\ IF LockAssetOnJoin
         THEN /\ assetLock = None
              /\ IF asset = "ARCHIVED"
                   THEN reqPc' = [reqPc EXCEPT ![r] = "done"] /\ UNCHANGED assetShare
                   ELSE reqPc' = [reqPc EXCEPT ![r] = "begun"] /\ assetShare' = assetShare \cup {<<"requester", r>>}
         ELSE reqPc' = [reqPc EXCEPT ![r] = "begun"] /\ UNCHANGED assetShare
    /\ UNCHANGED <<asset, assetLock, ownerPc, ownerTo, toggles, rel, relLock,
                   revPc, revDecision, joinedArchived, requestedArchived>>

\* SELECT 1 FROM party_relationship WHERE asset_id, party_id AND status IN
\* ('REQUESTED','CLAIMED','VERIFIED') (plain read) -> 409 ALREADY_LINKED.
\* All requests here are from one party, so any live row counts.
ReqLive(r) ==
    /\ reqPc[r] = "begun"
    /\ IF \E o \in Reqs : rel[o] \in Live
         THEN reqPc' = [reqPc EXCEPT ![r] = "done"] /\ assetShare' = assetShare \ {<<"requester", r>>}
         ELSE reqPc' = [reqPc EXCEPT ![r] = "checked"] /\ UNCHANGED assetShare
    /\ UNCHANGED <<asset, assetLock, ownerPc, ownerTo, toggles, rel, relLock,
                   revPc, revDecision, joinedArchived, requestedArchived>>

\* INSERT ... status 'REQUESTED'; audit; commit. The unique index refuses a
\* second live row for the party (WP-0074; per role before), and request_link
\* answers 409 ALREADY_LINKED.
ReqInsert(r) ==
    /\ reqPc[r] = "checked"
    /\ reqPc' = [reqPc EXCEPT ![r] = "done"] /\ assetShare' = assetShare \ {<<"requester", r>>}
    /\ IF \E o \in Reqs : rel[o] \in Live /\ (UniqueLivePerParty \/ RoleOf[o] = RoleOf[r])
         THEN UNCHANGED <<rel, requestedArchived>>
         ELSE /\ rel' = [rel EXCEPT ![r] = "REQUESTED"]
              /\ requestedArchived' = (requestedArchived \/ asset = "ARCHIVED")
    /\ UNCHANGED <<asset, assetLock, ownerPc, ownerTo, toggles, relLock,
                   revPc, revDecision, joinedArchived>>

\* withdraw_request: UPDATE ... SET status = 'ENDED' WHERE status = 'REQUESTED'
\* (takes the row lock, so it waits for a reviewer holding it).
Withdraw(r) ==
    /\ rel[r] = "REQUESTED" /\ relLock[r] = None
    /\ rel' = [rel EXCEPT ![r] = "ENDED"]
    /\ UNCHANGED <<asset, assetLock, assetShare, ownerPc, ownerTo, toggles, relLock,
                   reqPc, revPc, revDecision, joinedArchived, requestedArchived>>

-----------------------------------------------------------------------------
(* Reviewer: admin.py decide_claim, one attempt per relationship.          *)

\* SELECT ... FROM party_relationship WHERE id = :r FOR UPDATE; then
\* TRANSITIONS.get((row.status, decision)) or 409.
RevLock(r, d) ==
    /\ revPc[r] = "wait" /\ rel[r] /= "NONE" /\ relLock[r] = None
    /\ revDecision' = [revDecision EXCEPT ![r] = d]
    /\ IF rel[r] = "REQUESTED"
         THEN revPc' = [revPc EXCEPT ![r] = "locked"] /\ relLock' = [relLock EXCEPT ![r] = "reviewer"]
         ELSE revPc' = [revPc EXCEPT ![r] = "done"] /\ UNCHANGED relLock      \* 409
    /\ UNCHANGED <<asset, assetLock, assetShare, ownerPc, ownerTo, toggles, rel,
                   reqPc, joinedArchived, requestedArchived>>

\* if new_status == "VERIFIED": require_active(conn, asset_id) -- SELECT status
\* FROM asset.asset ... FOR SHARE (a plain SELECT before WP-0073).
RevCheckActive(r) ==
    /\ revPc[r] = "locked"
    /\ IF revDecision[r] = "VERIFY"
         THEN /\ (LockAssetOnJoin => assetLock = None)
              /\ IF asset = "ARCHIVED"
                   THEN /\ revPc' = [revPc EXCEPT ![r] = "done"]               \* 409 ASSET_ARCHIVED
                        /\ relLock' = [relLock EXCEPT ![r] = None]
                        /\ UNCHANGED assetShare
                   ELSE /\ revPc' = [revPc EXCEPT ![r] = "checked"]
                        /\ assetShare' = IF LockAssetOnJoin THEN assetShare \cup {<<"reviewer", r>>}
                                                            ELSE assetShare
                        /\ UNCHANGED relLock
         ELSE revPc' = [revPc EXCEPT ![r] = "checked"] /\ UNCHANGED <<relLock, assetShare>>
    /\ UNCHANGED <<asset, assetLock, ownerPc, ownerTo, toggles, rel, revDecision,
                   reqPc, joinedArchived, requestedArchived>>

\* UPDATE party_relationship SET status = :st ...; decision, citations,
\* audit, notifications; commit.
RevCommit(r) ==
    /\ revPc[r] = "checked"
    /\ LET new == IF revDecision[r] = "VERIFY" THEN "VERIFIED" ELSE "REJECTED" IN
       /\ rel' = [rel EXCEPT ![r] = new]
       /\ joinedArchived' = (joinedArchived \/ (new = "VERIFIED" /\ asset = "ARCHIVED"))
    /\ revPc' = [revPc EXCEPT ![r] = "done"] /\ relLock' = [relLock EXCEPT ![r] = None]
    /\ assetShare' = assetShare \ {<<"reviewer", r>>}
    /\ UNCHANGED <<asset, assetLock, ownerPc, ownerTo, toggles, revDecision,
                   reqPc, requestedArchived>>

-----------------------------------------------------------------------------
Done ==
    /\ ownerPc = "idle" /\ \A r \in Reqs : reqPc[r] = "done"
    /\ UNCHANGED vars

Next ==
    \/ \E to \in {"ARCHIVED", "ACTIVE"} : OwnerLock(to)
    \/ OwnerCommit
    \/ \E r \in Reqs : ReqMatch(r) \/ ReqBegin(r) \/ ReqLive(r) \/ ReqInsert(r) \/ Withdraw(r)
    \/ \E r \in Reqs, d \in {"VERIFY", "REJECT"} : RevLock(r, d)
    \/ \E r \in Reqs : RevCheckActive(r) \/ RevCommit(r)
    \/ Done

Spec == Init /\ [][Next]_vars

-----------------------------------------------------------------------------
(* Properties                                                              *)

\* P1 (WP-0062): nobody joins an archived asset. A reviewer's VERIFIED
\* decision never commits while the asset is ARCHIVED.
NoJoinWhileArchived == ~joinedArchived

\* P2 (WP-0069): request_link never leaves a REQUESTED relationship on an
\* archived asset; it answers 409 TITLE_ARCHIVED instead.
NoRequestOnArchived == ~requestedArchived

\* P3 (request_link ALREADY_LINKED): a party has at most one live
\* relationship with an asset, whatever the role.
OneLiveLinkPerParty == Cardinality({r \in Reqs : rel[r] \in Live}) <= 1

TypeOK ==
    /\ asset \in {"ACTIVE", "ARCHIVED"}
    /\ rel \in [Reqs -> {"NONE", "REQUESTED", "VERIFIED", "REJECTED", "ENDED"}]
=============================================================================
