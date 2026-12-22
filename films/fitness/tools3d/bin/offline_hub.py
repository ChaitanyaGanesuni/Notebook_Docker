"""Run a script with torch.hub's GitHub website check skipped (the repo code is pre-cloned into $TORCH_HOME/hub)."""
import runpy, sys, torch.hub as H
H._parse_repo_info = lambda github: (*github.split(":")[0].split("/"), github.split(":")[1] if ":" in github else "main")
H._validate_not_a_forked_repo = lambda *a, **k: None
script = sys.argv[1]; sys.argv = sys.argv[1:]; runpy.run_path(script, run_name="__main__")
