"""Keeps one Blender running for a scene: reads one JSON request per line on stdin and answers each
on file descriptor 3, so whatever Blender or a script prints on stdout cannot break the protocol."""

import json
import os
import sys
import traceback

from scene import open_scene, run, save

RECIPE_ERROR = "recipe error: "
START_DIR = os.getcwd()


def handle(request):
    op = request["op"]
    if op == "open":
        open_scene(request.get("path"))
        return None
    if op == "run":
        os.chdir(START_DIR)
        return run(request["recipe"], request["params"], request["files"], request["out"])
    if op == "save":
        save(request["path"])
        return None
    raise ValueError("unknown op " + str(op))


def error_of(error):
    printed = getattr(error, "printed", "").strip()
    printed = printed and "\nIt had printed:\n" + printed
    if isinstance(error, SystemExit):
        message = str(error.code)
        if message.startswith(RECIPE_ERROR):
            return {
                "ok": False,
                "error": message[len(RECIPE_ERROR) :] + printed,
                "recipe_error": True,
            }
    tail = "".join(traceback.format_exception(error)).strip().split("\n")[-10:]
    told = "Blender failed:\n" + "\n".join(tail) + printed
    return {"ok": False, "error": told, "recipe_error": False}


def serve():
    replies = os.fdopen(3, "w", encoding="utf-8")

    def reply(body):
        replies.write(json.dumps(body) + "\n")
        replies.flush()

    reply({"ok": True, "result": "ready"})
    for line in sys.stdin:
        if not line.strip():
            continue
        try:
            reply({"ok": True, "result": handle(json.loads(line))})
        except BaseException as error:  # noqa: B036 -- a script's sys.exit or fail() must not end the host
            reply(error_of(error))


serve()
