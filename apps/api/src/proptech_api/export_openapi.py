"""Write the OpenAPI 3.1 contract (TF-001 §8) that the web and mobile clients generate types from.

  python -m proptech_api.export_openapi ../../contracts/openapi/openapi.json

A test fails when the committed contract drifts from the running app, so a
route change cannot reach the clients without regenerating their types.
"""

import json
import sys

from proptech_api.main import app


def render() -> str:
    return json.dumps(app.openapi(), indent=2, sort_keys=True, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    with open(sys.argv[1], "w", encoding="utf-8") as fh:
        fh.write(render())
