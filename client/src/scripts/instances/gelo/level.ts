import { gel_events, type Stream } from "common/engine/core.ts";
import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { type GameGELO } from "../gel.ts";

export type CC_Level=GameGELO&{
    path:string
}

export const cc_level:ComponentDef<CC_Level>={
    id_string:"cc_level",
    events:{
        [gel_events.bind](){
            this.path=""
        },
        [gel_events.net_decode](stream:Stream){
            //this.path=stream.read_string(1)
        },
    },
}
