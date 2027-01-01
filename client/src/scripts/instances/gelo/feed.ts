import { gel_events, type Stream } from "common/engine/core.ts";
import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { decode_feed_message } from "common/scripts/net/feed.ts";
import { type GameGELO } from "../gel.ts";

export type CC_Feed=GameGELO

export const cc_feed:ComponentDef<CC_Feed>={
    id_string:"cc_feed",
    events:{
        [gel_events.bind](){
            this.name_id="feed"
        },
        [gel_events.net_decode](stream:Stream){
            for(const m of stream.read_array(()=>decode_feed_message(stream),2)){
                this.scene.ui?.signal("feed_message",m)
            }
        },
    },
}
