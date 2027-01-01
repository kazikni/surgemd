import { ClientApplication, HideElement, Renderer, ShowElement } from "common/engine/web.ts"
import { api, ConfigCasters, ConfigDefaultActions, ConfigDefaultValues, is_mobile, sources } from "./config.ts"
import { LoadingScreenScene } from "../scenes/loading_screen.ts";
import { MenuScene } from "../scenes/menu/scene.ts";
import { GameDefinition } from "common/scripts/definitions/game_defs.ts"
import { Color, ColorM, FileManager, Language, Matrix, matrix4, Numeric, Path, random, StaticStream, TranslationManager, v2, Vec2 } from "common/engine/core.ts";
import { ApiSettings, game_version } from "common/scripts/config/config.ts";
import { warning_popup } from "../scenes/menu/def.ts";
import { CutsceneScene } from "../scenes/cutscene/scene.ts";
import { OnlineGameOptions, P2PGameOptions, PlayScene, ReplayGameOptions, type PlaySceneKind } from "../scenes/play/scene.ts";
import { EditorScene } from "../scenes/editor/scene.ts";
import { InitialScreenScene } from "../scenes/initial_screen/scene.ts";
import { JoinData, type LoadingRequest } from "common/scripts/net/main_packet.ts";
import { LoadoutPreset } from "common/scripts/definitions/utils.ts";
import { type WorkerGameOptions } from "../scenes/play/worker.ts";
import { RoomClient } from "./room.ts";
import { components } from "../instances/components.ts";
import { is_binary } from "./desktop.ts";

export class Application extends ClientApplication{
    menu_scene=new MenuScene()
    loading_scene=new LoadingScreenScene()
    cutscene_scene=new CutsceneScene()
    editor_scene=new EditorScene(this)
    play_scene!:PlayScene

    loaded:boolean=false

    definitions:GameDefinition=new GameDefinition()
    fs:FileManager
    translation:TranslationManager=new TranslationManager()

    api_public?:ApiSettings
    api_url:string=api.url

    room?:RoomClient

    world_shadow:{
        enabled:boolean
        color: Color
        matrix: Matrix
        offset: Vec2
        scale: Vec2
    }

    theme_colors:Record<string,string>={}

    constructor(fs:FileManager,renderer:Renderer){
        super(renderer)
        this.fs=fs

        this.sounds.create_bus("music")
        this.sounds.create_bus("ambient")
        this.sounds.create_bus("objects")

        this.sounds.create_controller("music","music")
        this.sounds.create_controller("ambient","ambient")

        this.save.settings.casters=ConfigCasters
        this.save.settings.default_values=ConfigDefaultValues
        this.save.settings.default_actions=ConfigDefaultActions
        this.save.settings.compatible_version=1
        this.save.settings.version=1

        this.world_shadow={
            enabled:true,
            color:ColorM.hex("#0014"),
            matrix:matrix4.translation_2d(v2(0.1,0.1)),
            offset:v2(0.1,0.1),
            scale:v2(1,1)
        }
    }

    async initialize(){
        await this.cutscene_scene.init(this)

        document.body.classList.toggle("game-mobile-version",is_mobile)
        if(is_mobile){
            document.body.style.setProperty("--ui-panel-backdrop-filter","none")
        }

        await this.save.settings.init(is_binary?{type:"file",fs:this.fs,path:sources.save.file}:{
            type:"localstorage",
            key:sources.save.key
        })

        const post_proccess=this.save.settings.get_var("graphics_post_proccess")
        if(post_proccess>0)ShowElement(document.querySelector("#vignetting-gfx") as HTMLDivElement)
        else HideElement(document.querySelector("#vignetting-gfx") as HTMLDivElement)

        if(post_proccess>1)ShowElement(document.querySelector("#tiltshift-gfx") as HTMLDivElement)
        else HideElement(document.querySelector("#tiltshift-gfx") as HTMLDivElement)
        this.sounds.master_bus.set_volume(Numeric.clamp(this.save.settings.get_var("sounds_master_volume"),0,1))
        this.sounds.buses.get("music")!.set_volume(Numeric.clamp(this.save.settings.get_var("sounds_music_volume"),0,1))
        this.sounds.buses.get("ambient")!.set_volume(Numeric.clamp(this.save.settings.get_var("sounds_ambient_volume"),0,1))

        await this.loading_scene.preload_loading_screens(sources.loading_screens)

        let intro:Promise<void>|undefined
        if(this.save.settings.get_var("ui_show_intro")){
            const initial_screen=new InitialScreenScene(sources.intro)
            await initial_screen.init(this)
            this.scene=initial_screen
            await initial_screen.show()
            intro=initial_screen.finish().then(()=>{
                intro=undefined
                if(this.scene===initial_screen)this.scene=this.loading_scene
            })
        }else{
            this.scene=this.loading_scene
        }

        this.input.add_axis("movement","move_up","move_down","move_left","move_right","left")
        this.input.add_axis("aim","aim_up","aim_down","aim_left","aim_right","right")

        this.translation.load_default_language(await(await fetch("/scripts/languages/en.json")).json() as Language,"main")
        this.translation.load_language(await(await fetch(`/scripts/languages/${this.save.settings.get_var("ui_translation")}.json`)).json() as Language,"main")

        this.reset_definitions()
        
        await this.resources.font_atlas("Russo-One","Russo-One")
        await this.load_resources(["/assets/kspr/common"])
        await this.menu_scene.init(this)

        this.play_scene=new PlayScene()

        await this.play_scene.init(this)
        this.loaded=true

        await intro
        const params=new URLSearchParams(location.search)
        const kind=(params.get("play")??"none")
        if(kind==="editor"){
            this.editor_scene.clear()
            this.scene=this.editor_scene
        }else if(kind!=="none"){
            const mode=params.get("mode")??undefined
            const map=params.get("map")
            const level=params.get("level")??undefined
            await this.play(kind as PlaySceneKind,{
                url:params.get("server")??undefined,
                config:{
                    mode:mode??"normal",
                    level:level===undefined?undefined:JSON.parse(level),
                    settings:map?{map:{def:map}}:{}
                },
            },undefined,params.get("record")==="true")
        }else{
            this.scene=this.menu_scene
        }
    }
    override on_update(dt: number): void {
        super.on_update(dt)
        if(this.play_scene&&this.scene!==this.play_scene&&this.play_scene.join_state!=="none")this.play_scene.receive_packets(dt)
    }

    get_loadout():LoadoutPreset{
        const female=this.save.settings.get_var("loadout_female")
        return {
            body: "body_1",
            body_tint:ColorM.hex2number(this.save.settings.get_var("loadout_body_tint")),
            eyes:female?"eyes_2":"eyes_1",
            hair:this.save.settings.get_var("loadout_hair"),
            hair_tint:ColorM.hex2number(this.save.settings.get_var("loadout_hair_tint")),
            accessorys:female?[random.choose(["white_hair_clip","white_hair_clip_2","white_hair_bow"])]:undefined,
            shirt:this.save.settings.get_var("loadout_shirt"),
            legs:this.save.settings.get_var("loadout_legs"),
            foot:this.save.settings.get_var("loadout_foot"),
            wrapping:this.save.settings.get_var("loadout_wrapping_weapons"),
            badge:this.save.settings.get_var("loadout_badge")||undefined,
            emote:{
                dead:this.save.settings.get_var("loadout_emote_death"),
                win:this.save.settings.get_var("loadout_emote_victory")
            }
        }
    }
    async play(kind:PlaySceneKind,options?:WorkerGameOptions|OnlineGameOptions|ReplayGameOptions|P2PGameOptions,join?:JoinData,record:boolean=false){
        if(kind==="none")return
        const game=this.play_scene
        switch(kind){
            case "replay":
                await game.replay_initialize(options as ReplayGameOptions)
                this.scene=game
                return
            case "worker":
                await game.worker_initialize(options as WorkerGameOptions)
                break
            case "online":
                await game.online_initialize(options as OnlineGameOptions)
                break
            case "p2p":
                await game.p2p_initialize(options as P2PGameOptions)
                break
        }
        if(record)game.toggle_record()

        await game.join(join??{
            name:this.save.settings.get_var("loadout_name")??"",
            loadout:this.get_loadout()
        })
        this.scene=game
    }

    override on_bind(){
        return this.initialize()
    }

    reset_definitions(){
        this.definitions.reset()
        this.definitions.add_definitions({main:{components}})
    }
    async load_request(request:LoadingRequest){
        this.reset_definitions()
        this.definitions.add_definitions(request.definitions)
        await this.load_resources(request.textures,request.assets_map,request.language_paths)
    }
    async load_resources(agro:string[]=[],assets:Record<string,string>={},language_paths:string[]=[],definitions:string[]=[]){
        agro=["/assets/kspr/main",...agro]
        for(const p in this.resources.imported){
            if(agro.includes(p))continue
            this.resources.unload_imported(p)
        }
        let resolution = this.save.settings.get_var("graphics_resolution")
        for(const tt of agro){
            if(this.resources.imported[tt])continue
            const v=await this.resources.load_json(`${tt}/settings.json`,this.loading_scene.set_current)

            for(const f of (v.files as string[])){
                const path=Path.join_simple(tt,f)
                this.loading_scene.set_current(path)
                if(f.startsWith("sounds")){
                    await this.resources.load_source(tt,path)
                }else if(f.startsWith("sheets/sheet_"+resolution)){
                    resolution=""
                    await this.resources.load_source(tt,path)
                }
            }
        }
        this.translation.clear("ingame")
        for(const languages_path of language_paths){
            try{
                this.translation.load_default_language(await this.resources.load_json(`${languages_path}/en.json`),"ingame")
                this.translation.load_language(await this.resources.load_json(`${languages_path}/${this.save.settings.get_var("ui_translation")}.json`),"ingame")
            }catch(e){
                console.log(e)
            }
        }
        for(const d of definitions){
            const stream=new StaticStream((await (await fetch(d)).bytes()).buffer)
            this.definitions.add_definitions(stream.read_any(4,4))
        }
        //this.resources.load_reverb("different_floor",{dry_volume:0.6,dry_lowpass:900})
        this.resources.load_reverb("different_floor",{sound:"reverb_1",volume:0.4,lowpass:1200,dry_volume:0.6,dry_lowpass:900})
    }
    async update_api(){
        this.api_url=this.save.settings.get_var("debug_api_replace")||api.url
        if(api.enabled){
            let js=this.api_public
            try{
                js=await(await fetch(`http${this.api_url}/get-public`,{ signal: AbortSignal.timeout(4000) })).json()
                if(js?.game_version!==game_version){
                    js=undefined
                    await this.menu_scene.popup.popup(warning_popup("Invalid Game Version. Please Update the game To play online"))
                }
            }catch(e){
                console.log(e)
                js=undefined
            }
            this.api_public=js
        }
    }

    override on_run(): void {
        super.on_run()
    }

    get_theme_color(name:string):string{
        if(this.theme_colors[name])return this.theme_colors[name]
        return this.save.settings.get_var(`ui_${name}_color`)??"#ffffff"
    }
    show_error(error:string){

    }
}