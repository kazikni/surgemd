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
            this.name_id="level"
            this.path=""
        },
        [gel_events.net_decode](stream:Stream){
            const [_has_cutscene]=stream.read_boolean_group()
            if(_has_cutscene){
                const cutscene=stream.read_any(3,3)
                this.app.scene=this.app.cutscene_scene
                this.app.cutscene_scene.show_cutscene(cutscene).then(()=>{
                    this.app.scene=this.app.play_scene
                })
            }
            //this.path=stream.read_string(1)
        },
    },
}
