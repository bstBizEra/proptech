"""Copy proposal into a NEW destination only. Default is preview. No Git, network or install."""
import argparse, pathlib, shutil
p=argparse.ArgumentParser(); p.add_argument('destination'); p.add_argument('--apply',action='store_true'); a=p.parse_args()
src=pathlib.Path(__file__).resolve().parents[1]/'scaffold'; dest=pathlib.Path(a.destination).absolute()
if dest.exists() or dest.is_symlink(): raise SystemExit('Refuse existing destination')
if not dest.parent.is_dir(): raise SystemExit('Parent must exist')
if src in dest.resolve().parents: raise SystemExit('Refuse destination inside template')
print(f'Proposed copy: {src} -> {dest}')
if a.apply: shutil.copytree(src,dest); print('Template copied; no repository or runtime initialized')
