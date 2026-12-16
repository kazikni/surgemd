import { ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { cc_deadzone } from "./gelo/deadzone.ts";
import { cc_map_info } from "./gelo/map_info.ts";
import { cc_gamemap } from "./gelo/map.ts";
import { cc_ambient } from "./gelo/ambient/ambient.ts";
import { cc_rain } from "./gelo/ambient/rain.ts";
import { cc_freecam } from "./gelo/free_cam.ts";

export const components:ComponentDef[]=[
    cc_gamemap,
    cc_deadzone,
    cc_map_info,
    cc_ambient,
    cc_rain,
    cc_freecam,
]