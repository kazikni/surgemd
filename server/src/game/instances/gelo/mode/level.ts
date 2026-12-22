import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { GELONet, type SimulatedGELO } from "../../../main/base.ts";
import { CutsceneCommand, CutsceneCommandType, type FileManager, gel_events, parseJSONC, type Stream } from "common/engine/core.ts";
import { type GameConfig } from "common/scripts/config/config.ts";
import { type LevelDefinition } from "../../../maps/level_definition.ts";
import { mode_events, type ModeManager } from "../../../modes/mode_manager.ts";
import { FinishAction, type GameOver } from "common/scripts/net/gameover_packet.ts";

export type SI_Level=SimulatedGELO&{
    fs:FileManager
    path:string
    def:LevelDefinition

    _cutscene?:{
        dirty:boolean
        solve:(v:any)=>void
        cutscene:CutsceneCommand[]
    }

    load(fs:FileManager,path:string):Promise<void>
    get_config(config:GameConfig):GameConfig

    show_cutscene(cutscene:CutsceneCommand[]):Promise<any>

    init(mode:ModeManager):Promise<void>|void
}

export const si_level:ComponentDef<SI_Level>={
    id_string:"si_level",
    events:{
        [gel_events.bind](){
            this.name_id="level"
            this.net_type=GELONet.General
        },
        [gel_events.net_encode](stream:Stream){
            stream.write_boolean_group(this._cutscene?.dirty)
            if(this._cutscene!==undefined){
                stream.write_any(this._cutscene.cutscene,3,3)
            }
            //stream.write_string(this.path,1)
        },
        [gel_events.net_update](stream:Stream){
            if(this._cutscene){
                this._cutscene.dirty=false
            }
            //stream.write_string(this.path,1)
        },
    },
    methods:{
        async load(fs:FileManager,path:string){
            this.fs=fs
            this.path=path
            this.def=parseJSONC(await fs.read_file(`${path}/level.jsonc`)) as LevelDefinition
            if(!this.def.mode?.mode)throw new Error(`Level "${path}" Has No Mode`)
            this.net_dirty=true
        },
        get_config(config:GameConfig):GameConfig{
            return {
                ...config,
                mode:this.def.mode!.mode,
                settings:{...config.settings,...this.def.mode!.settings},
            }
        },
        init(mode:ModeManager):void{
            mode.signals.on(mode_events.player_make_gameover,(e:GameOver)=>{
                e.finish_action=e.win?FinishAction.Restart:FinishAction.Restart
                return e
            })
        },
        show_cutscene(cutscene:CutsceneCommand[]):Promise<any>{
            return new Promise<void>((resolve) => {
                this._cutscene={
                    dirty:true,
                    cutscene:cutscene,
                    solve:resolve
                }
                this.net_dirty=true
            })
        }
    },
}
