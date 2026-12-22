import { type CutsceneCommand, gel_events, type Stream } from "common/engine/core.ts";
import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { cutscene_end_signal } from "common/scripts/net/level.ts";
import { type GameGELO } from "../gel.ts";
import { type PlayScene } from "../../scenes/play/scene.ts";

export type CC_Level=GameGELO&{
    path:string
    playing:boolean

    play_cutscene(cutscene:CutsceneCommand[]):Promise<void>
}

export const cc_level:ComponentDef<CC_Level>={
    id_string:"cc_level",
    events:{
        [gel_events.bind](){
            this.name_id="level"
            this.path=""
            this.playing=false
        },
        [gel_events.net_decode](stream:Stream){
            const [has_cutscene]=stream.read_boolean_group()
            if(has_cutscene)this.play_cutscene(stream.read_any(3,3) as CutsceneCommand[])
        },
        [gel_events.unregistry](){
            if(this.playing&&this.app.scene===this.app.cutscene_scene)this.app.scene=this.app.play_scene
            this.playing=false
        },
    },
    methods:{
        async play_cutscene(cutscene:CutsceneCommand[]){
            if(this.playing||this.app.save.settings.get_var("debug_no_cutscenes"))return
            const scene=this.scene as unknown as PlayScene
            if(scene.kind==="replay")return
            this.playing=true
            this.app.scene=this.app.cutscene_scene
            await this.app.cutscene_scene.show_cutscene(cutscene)
            if(!this.playing)return
            this.playing=false
            if(this.app.scene===this.app.cutscene_scene)this.app.scene=this.app.play_scene
            scene.client?.emit(cutscene_end_signal)
        },
    },
}
