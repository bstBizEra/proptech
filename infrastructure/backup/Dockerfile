# bProp backup and restore (WP-0156): pg_dump 17 from the same PostGIS image the database runs,
# plus restic (encrypted, deduplicated snapshots) and rclone (S3 objects). All pinned by digest.
FROM docker.io/restic/restic:0.20.0@sha256:93999df80d4ac6cb148e82d2ef1fe6a81996f17ff535e772723538211b31555a AS restic
FROM docker.io/rclone/rclone:1.76.1@sha256:62dae32d3bf7a5d665b6bdb184ae8a154f94a4ef3481de0172d9f25768166134 AS rclone

FROM docker.io/postgis/postgis:17-3.6-alpine@sha256:92774d862d74a7f06ea5d7d10bd2ad1532cc270520ab290948f6fef9026ea0fa
COPY --from=restic /usr/bin/restic /usr/local/bin/restic
COPY --from=rclone /usr/local/bin/rclone /usr/local/bin/rclone
COPY env.sh backup.sh restore.sh /opt/bprop/
RUN chmod 0755 /opt/bprop/*.sh && install -d -o postgres -g postgres -m 0700 /work
USER postgres
VOLUME /work
ENTRYPOINT []
CMD ["/opt/bprop/backup.sh"]
