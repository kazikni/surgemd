import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { GELONet, type SimulatedGELO } from "../../../main/base.ts";
import { BaseGEL, create_script, type CutsceneCommand, CutsceneCommandType, type FileManager, gel_events, mergeDeep, parseJSONC, Path, type Stream } from "common/engine/core.ts";
import { GameLevelConfig, type GameConfig } from "common/scripts/config/config.ts";
import { type LevelCharacter, type LevelDefinition } from "../../../maps/level_definition.ts";
import { mode_events, type ModeManager } from "../../../modes/mode_manager.ts";
import { GameOverType, type GameOver } from "common/scripts/net/gameover_packet.ts";
import { type CharacterOption } from "common/scripts/net/level.ts";
import { type Human } from "../../objects/human/human.ts";

export const level_events={
    begin:"level_begin",
    before:"level_before",
    init:"level_init",
    start:"level_start",
    spawn_player:"level_spawn_player",
    game_finish:"level_game_finish",
    load_character:"level_load_character",
} as const

export interface LevelFinishEvent{
    winners:Human[]
    win:boolean
}

export type SI_Level=SimulatedGELO&{
    fs:FileManager
    path:string
    config:GameLevelConfig
    def:LevelDefinition
    mode?:ModeManager<any>
    spawned:Set<number>

    _cutscene?:{
        dirty:boolean
        solve:()=>void
        cutscene:CutsceneCommand[]
    }
    _selection?:{
        dirty:boolean
        solve:(index:number)=>void
        characters:CharacterOption[]
    }

    initialize_mode?:(config:GameConfig)=>GameConfig|undefined|Promise<GameConfig|undefined>

    load(fs:FileManager,config:GameLevelConfig):Promise<void>
    get_config(config:GameConfig):Promise<GameConfig>
    init(mode:ModeManager<any>):void

    show_cutscene(cutscene:CutsceneCommand[]):Promise<void>
    end_cutscene():void
    character_selection(characters:LevelCharacter[]):Promise<number>
    end_character_selection(index:number):void
    make_level_intro(title_color?:string):CutsceneCommand[]

    resolve_path(path:string):string
    load_json(path:string):Promise<any>
    load_character(base:LevelCharacter):Promise<LevelCharacter>
    apply_character(human:Human,character:LevelCharacter):void
}

export const si_level:ComponentDef<SI_Level>={
    id_string:"si_level",
    events:{
        [gel_events.bind](){
            this.name_id="level"
            this.net_type=GELONet.General
            this.spawned=new Set()
        },
        [gel_events.net_encode](stream:Stream,full:boolean){
            const c=this._cutscene
            const s=this._selection
            const send_cutscene=c!==undefined&&(c.dirty||full)
            const send_selection=s!==undefined&&(s.dirty||full)
            stream.write_boolean_group(send_cutscene,send_selection)
            if(send_cutscene)stream.write_any(c!.cutscene,3,3)
            if(send_selection)stream.write_any(s!.characters,3,3)
        },
        [gel_events.net_update](){
            if(this._cutscene)this._cutscene.dirty=false
            if(this._selection)this._selection.dirty=false
        },
    },
    methods:{
        async load(fs:FileManager,config:GameLevelConfig){
            this.fs=fs
            this.path=config.path
            this.config=config
            this.def=parseJSONC(await fs.read_file(this.resolve_path("level.jsonc"))) as LevelDefinition
            const source=await fs.read_file(this.resolve_path(this.def.script??"level.js"))
            const script=create_script(source,this.app.globals)() as ComponentDef|undefined
            if(script)this.add_component(script)
            this.net_dirty=true
        },
        async get_config(config:GameConfig):Promise<GameConfig>{
            const mode=(await this.initialize_mode?.(config))??this.def.mode
            if(!mode?.mode)throw new Error(`Level "${this.path}" Has No Mode`)
            return {
                ...config,
                level:this.config,
                mode:mode.mode,
                settings:{...config.settings,...mode.settings},
            }
        },
        init(mode:ModeManager<any>){
            this.mode=mode
            mode.signals.on(mode_events.make_gameover,(e:GameOver)=>{
                e.type=GameOverType.Restart
                return e
            })
            const is_bot=(h:Human)=>this.app.players.humans_conn.get(h.id)?.is_bot??false
            let before:Promise<void>|undefined
            this.app.players.signals.on("join",()=>before??=BaseGEL.emit_event_await(this,level_events.before))
            mode.signals.on(mode_events.human_spawn,(h:Human)=>{
                if(is_bot(h))return
                const first=!this.spawned.has(h.id)
                this.spawned.add(h.id)
                this.emit_event(level_events.spawn_player,h,first)
            })
            mode.signals.on(mode_events.human_join,(h:Human)=>{
                if(!is_bot(h)&&!mode.started)mode.start(true)
            })
            mode.signals.on(mode_events.human_respawn,(h:Human)=>{
                if(!is_bot(h))this.emit_event(level_events.spawn_player,h,false)
            })
            mode.signals.on(mode_events.start,()=>{
                this.emit_event(level_events.start)
            })
            mode.signals.on(mode_events.finish,(winners:Human[])=>{
                const win=winners.some((w)=>{
                    const conn=this.app.players.of(w)
                    return !w.dead&&conn!==undefined&&conn.connected&&!conn.is_bot
                })
                this.emit_event(level_events.game_finish,{winners,win} satisfies LevelFinishEvent)
            })

            this.emit_event(level_events.init,this.config)
        },
        show_cutscene(cutscene:CutsceneCommand[]):Promise<void>{
            this._cutscene?.solve()
            return new Promise<void>((resolve)=>{
                this._cutscene={
                    dirty:true,
                    cutscene,
                    solve:resolve,
                }
                this.net_dirty=true
            })
        },
        end_cutscene(){
            const c=this._cutscene
            if(!c)return
            this._cutscene=undefined
            this.net_dirty=true
            c.solve()
        },
        character_selection(characters:LevelCharacter[]):Promise<number>{
            this._selection?.solve(0)
            return new Promise<number>((resolve)=>{
                this._selection={
                    dirty:true,
                    solve:resolve,
                    characters:characters.map((c)=>({
                        name:c.name??"",
                        description:c.description??"",
                        icon:c.icon??"",
                        color:c.group_color??0xffffff,
                    })),
                }
                this.net_dirty=true
            })
        },
        end_character_selection(index:number){
            const s=this._selection
            if(!s||!s.characters[index])return
            this._selection=undefined
            this.net_dirty=true
            s.solve(index)
        },
        make_level_intro(title_color:string="blue"):CutsceneCommand[]{
            const meta=this.def.meta
            return [{
                type:CutsceneCommandType.SetContentText,
                content:[
                    {value:meta.name,style:"nn_title_"+title_color},
                    {value:meta.location,style:"nn_location"},
                    {value:meta.date,style:"nn_date"},
                    {value:meta.description,style:"nn_description"},
                ],
            },{type:CutsceneCommandType.Wait,time:3}]
        },
        resolve_path(path:string):string{
            return Path.join(this.path,path)
        },
        async load_json(path:string):Promise<any>{
            return parseJSONC(await this.fs.read_file(this.resolve_path(path)))
        },
        async load_character(base:LevelCharacter):Promise<LevelCharacter>{
            let ret:LevelCharacter=base
            if(base.path){
                const paths=typeof base.path==="string"?[base.path]:base.path
                const content:LevelCharacter[]=[]
                for(const p of paths)content.push(await this.load_character(await this.load_json(p)))
                ret=mergeDeep({} as LevelCharacter,...content,base)
            }
            return this.emit_event_arg_sequence(level_events.load_character,ret) as LevelCharacter
        },
        apply_character(human:Human,character:LevelCharacter){
            human.set_preset(character)
        },
    },
}
