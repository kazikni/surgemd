import { type CutsceneCommand, gel_events, type Stream } from "common/engine/core.ts";
import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { character_selected_signal, type CharacterOption, cutscene_end_signal } from "common/scripts/net/level.ts";
import { type GameGELO } from "../gel.ts";
import { type PlayScene } from "../../scenes/play/scene.ts";

export type CC_Level=GameGELO&{
    path:string
    playing:boolean

    play_cutscene(cutscene:CutsceneCommand[]):Promise<void>
    select_character(characters:CharacterOption[]):Promise<void>
    run_screen(signal:string,run:()=>Promise<unknown>):Promise<void>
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
            const [has_cutscene,has_selection]=stream.read_boolean_group()
            const cutscene=has_cutscene?stream.read_any(3,3) as CutsceneCommand[]:undefined
            const characters=has_selection?stream.read_any(3,3) as CharacterOption[]:undefined
            if(cutscene)this.play_cutscene(cutscene)
            else if(characters)this.select_character(characters)
            else if(!this.playing)this.app.cutscene_scene.release()
        },
        [gel_events.unregistry](){
            if(this.playing&&this.app.scene===this.app.cutscene_scene)this.app.scene=this.app.play_scene
            this.playing=false
            this.app.cutscene_scene.release()
        },
    },
    methods:{
        async play_cutscene(cutscene:CutsceneCommand[]){
            if(this.app.save.settings.get_var("debug_no_cutscenes")){
                (this.scene as unknown as PlayScene).client?.emit(cutscene_end_signal)
                return
            }
            await this.run_screen(cutscene_end_signal,()=>this.app.cutscene_scene.show_cutscene(cutscene))
        },
        async select_character(characters:CharacterOption[]){
            await this.run_screen(character_selected_signal,()=>this.app.cutscene_scene.select_character(characters))
        },
        async run_screen(signal:string,run:()=>Promise<unknown>){
            const scene=this.scene as unknown as PlayScene
            if(this.playing||scene.kind==="replay")return
            this.playing=true
            this.app.scene=this.app.cutscene_scene
            this.app.cutscene_scene.hold()
            const ret=await run()
            if(!this.playing)return
            this.playing=false
            if(this.app.scene===this.app.cutscene_scene){
                if(scene.join_state==="joined")this.app.scene=this.app.play_scene
                this.app.cutscene_scene.hold()
            }
            scene.client?.emit(signal,ret)
        },
    },
}
