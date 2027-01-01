import { ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { cc_deadzone } from "./gelo/deadzone.ts";
import { cc_player_info } from "./gelo/player_info.ts";
import { cc_general_info } from "./gelo/general_info.ts";
import { cc_feed } from "./gelo/feed.ts";
import { cc_gamemap } from "./gelo/map.ts";
import { cc_ambient } from "./gelo/ambient/ambient.ts";
import { cc_rain } from "./gelo/ambient/rain.ts";
import { cc_freecam } from "./gelo/free_cam.ts";
import { cc_level } from "./gelo/level.ts";

export const components:ComponentDef[]=[
    cc_gamemap,
    cc_deadzone,
    cc_general_info,
    cc_player_info,
    cc_feed,
    cc_ambient,
    cc_rain,
    cc_freecam,
    cc_level,
]