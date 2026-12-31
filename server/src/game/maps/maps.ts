import { BRMapDef, type MapDef } from "./base.ts";
import { NormalMap } from "./normal.ts";
import { TundraMap } from "./tundra.ts";
import { WarMap } from "./war.ts";
import { DebugMap, SingleBuildMap } from "./debug.ts";

export const Maps:Record<string,BRMapDef>={
    normal:NormalMap,
    tundra:TundraMap,
    war:WarMap,
    debug:DebugMap,
    single_building:SingleBuildMap,
}
export function get_map_def(def?:MapDef|string):MapDef{
    if(def===undefined)return NormalMap
    if(typeof def==="string")return Maps[def]??NormalMap
    return def
}
