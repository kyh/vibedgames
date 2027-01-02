import os

import bpy

from prelude import IN, OUT, armatures, export_glb, import_model, meshes, reset, write_result

reset()
objects, actions = import_model(IN["model_url"])
export_glb(os.path.join(OUT, "model.glb"))
write_result(
    {
        "actions": [a.name for a in bpy.data.actions],
        "armatures": len(armatures(objects)),
        "meshes": len(meshes(objects)),
    }
)
