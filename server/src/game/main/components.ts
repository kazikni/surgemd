import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { si_gamemap } from "../gelo/map.ts";
import { si_deadzone } from "../gelo/deadzone.ts";
import { si_ambient } from "../gelo/ambient/ambient.ts";
import { si_rain, si_snow_rain } from "../gelo/ambient/rain.ts";

export const components:ComponentDef[]=[
    si_gamemap,
    si_deadzone,
    si_ambient,
    si_rain,
    si_snow_rain,
]
