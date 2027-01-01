import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { si_gamemap } from "../instances/gelo/map.ts";
import { si_deadzone } from "../instances/gelo/deadzone.ts";
import { si_player_info } from "../instances/gelo/player_info.ts";
import { si_ambient } from "../instances/gelo/ambient/ambient.ts";
import { si_rain, si_snow_rain } from "../instances/gelo/ambient/rain.ts";
import { si_level } from "../instances/gelo/mode/level.ts";
import { si_general_info } from "../instances/gelo/general_info.ts";
import { si_feed } from "../instances/gelo/feed.ts";

export const components:ComponentDef[]=[
    si_gamemap,
    si_deadzone,
    si_general_info,
    si_player_info,
    si_feed,
    si_ambient,
    si_rain,
    si_snow_rain,
    si_level,
]
