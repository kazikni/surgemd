import { AbstractApplication, Client, ClientsManager, FetchFileManager, type FileManager, SignalManager } from "common/engine/core.ts";
import { type GameDataBase, type ServerGameApplication } from "common/engine/server/server.ts";
import { type GameConfig } from "common/scripts/config/config.ts";
import { GameDefinition } from "common/scripts/definitions/game_defs.ts";
import { GELONet, type SimApplication } from "./base.ts";
import { mode_events } from "../modes/mode_manager.ts";
import { setup_game_scene } from "../modes/modes.ts";
import { simulation_defs, SimulationDefs, SimulationScene } from "./scene.ts";
import { PlayerManager } from "../players/conn.ts";
import { components } from "./components.ts";
import {globals} from "common/scripts/scripts.ts"
import { level_events } from "../instances/gelo/mode/level.ts";
import { BasicHumanAI } from "../instances/objects/human/ai/basic_ai.ts";

export interface GameData extends GameDataBase{
    initialized:boolean
    running:boolean
    started:boolean
    finished:boolean
    closed:boolean
    can_join:boolean
    living_count:number
}

export interface GameAppConfig{
    tps:number
    ntps:number
    finish_delay?:number
    debug?:{
        debug_menu?:boolean
    }
}

export class Game extends AbstractApplication implements ServerGameApplication,SimApplication{
    id:number=0
    definitions:GameDefinition=new GameDefinition()
    signals:SignalManager=new SignalManager()

    clients:ClientsManager
    fs:FileManager
    config:GameAppConfig
    game_config?:GameConfig

    readonly ntps:number
    sim:SimulationScene

    initialized:boolean=false
    private net_timer:number=0
    private last_data:string=""


    globals:Record<string,any>={
        ...globals,
        level_events,
        mode_events,
        BasicHumanAI,
        GELONet
    }

    players:PlayerManager

    handle_connection:(client: Client, username: string) => void
    constructor(config:GameAppConfig,clients:ClientsManager,fs:FileManager=new FetchFileManager(),defs:SimulationDefs=simulation_defs){
        super(config.tps)
        this.config=config
        this.ntps=config.ntps
        this.clients=clients
        this.fs=fs
        this.sim=new SimulationScene(defs)
        this.scene=this.sim
        this.players=new PlayerManager(this)
        this.handle_connection=this.players.connect.bind(this.players)
    }

    async init(game_config:GameConfig){
        this.game_config=game_config
        this.initialized=false
        this.definitions.reset()
        this.definitions.add_definitions({main:{components}})

        const mode=await setup_game_scene(this.sim,game_config)

        mode.signals.on(mode_events.closed,()=>{
            console.log(`[GAME-${this.id}] Closed`)
        })
        mode.signals.on(mode_events.finish,()=>{
            console.log(`[GAME-${this.id}] Finished`)
            this.clock.add_timeout(()=>this.stop(),this.config.finish_delay??10)
        })

        this.initialized=true
        this.signals.emit("initialized")
        this.update_data()
    }

    get_data():GameData{
        const mode=this.sim.mode
        const initialized=this.initialized&&!!mode&&mode.initialized
        return {
            initialized,
            running:this.running,
            started:!!mode&&mode.started,
            finished:!!mode&&mode.finished,
            closed:!mode||mode.closed,
            can_join:initialized&&this.running&&mode.can_connect(),
            living_count:initialized?mode.get_living_humans().length:0,
        }
    }
    update_data(force:boolean=false){
        const data=this.get_data()
        const str=JSON.stringify(data)
        if(!force&&str===this.last_data)return
        this.last_data=str
        this.signals.emit("update_data",data)
    }

    override update(dt:number){
        super.update(dt)
        if(!this.initialized)return
        this.players.tick(dt)
        this.net_timer+=dt
        if(this.net_timer>=1/this.ntps){
            this.net_timer-=1/this.ntps
            if(this.net_timer>1/this.ntps)this.net_timer=0
            this.net_tick()
        }
        this.update_data()
    }
    net_tick(){
        this.players.net_update()
        this.sim.mode.net_update()
        this.sim.net_update()
        this.sim.objects.apply_destroy_queue()
    }

    override mainloop(rqf?:boolean,auto_mainloop?:boolean){
        this.clients.onconnection=this.handle_connection
        super.mainloop(rqf,auto_mainloop)
        this.update_data(true)
        console.log(`[GAME-${this.id}] Running`)
    }
    override on_stop(): void {
        this.update_data(true)
        this.clients.clear()
        this.players.clear()
        console.log(`[GAME-${this.id}] Stopped`)
    }
}