import { type DamageParams } from "../instances/objects/projectile/projectile.ts";
import { cloneDeep, LootTableGetItemCallback, LootTablesManager, SignalManager, Stream, Vec2 } from "common/engine/core.ts";
import { type JoinData } from "common/scripts/net/main_packet.ts";
import { GameConstants, Layers, object_instance_type, Spawn, type SpawnMode, type LootAditional, type LootData, type LootSetting, type LootTable } from "common/scripts/others/constants.ts";
import { loot_table_get_item } from "common/scripts/others/functions.ts";
import { type SimObject, type SimApplication, type SimulatedScene } from "../main/base.ts";
import { human_events } from "../instances/objects/human/events.ts";
import { type Human } from "../instances/objects/human/human.ts";
import { ObstacleDef } from "common/scripts/definitions/objects/obstacles.ts";
import { GrenadeDef } from "common/scripts/definitions/items/grenades.ts";
import { type PlayerConn } from "../players/conn.ts";
import { DefaultHumanLoadout, Player, PlayerStatus } from "../players/players.ts";
import { type VisiblePlayer } from "../instances/gelo/player_info.ts";
import { FinishAction, GameOver, GameOverType } from "common/scripts/net/gameover_packet.ts";

export type ModeGameover<S>={
    player:Player<S>
}&GameOver

export const mode_events={
    map_generated:"map_generated",
    initialized:"initialized",
    player_connect:"player_connect",
    player_disconnect:"player_disconnect",
    player_join:"player_join",
    player_leave:"player_leave",
    player_spawn:"player_spawn",
    player_respawn:"player_respawn",
    player_make_gameover:"player_make_gameover",
    player_finish_action:"player_finish_action",
    human_knocked:"human_knocked",
    human_die:"human_die",
    start:"start",
    finish:"finish",
    closed:"closed",
} as const

export interface GameRules{
    auto_start:boolean
    loot_settings:LootSetting
    humans:{
        knock_enabled:boolean
        friendly_fire:boolean
        drop_inventory:boolean
        critical_chance:number
        idle_critical_chance:number
        no_quickswitch:boolean
        reload_while_shoot:boolean
        hold_ammo:boolean
        modifiers:Record<string,number>
        help_up:{
            time:number
            distance:number
        }
    }
    score:{
        kill:number
        damage:number
        win:number
    }
    stop_delay:number
}

export abstract class ModeManager<S=PlayerStatus,Settings={}>{
    scene!:SimulatedScene
    app!:SimApplication

    settings:Settings
    rules:GameRules

    loot_tables:LootTablesManager<LootData,LootAditional,LootSetting>

    spawn_mode:SpawnMode=Spawn.grass
    spawn_layer:number=Layers.Normal

    initialized:boolean=false
    started:boolean=false
    finished:boolean=false
    closed:boolean=false
    destroyed:boolean=false
    time:number=0

    signals:SignalManager=new SignalManager()

    constructor(settings:Settings){
        this.settings=cloneDeep(settings)
        this.loot_tables=new LootTablesManager(loot_table_get_item as LootTableGetItemCallback<LootData,LootAditional,LootSetting>)
        this.rules={
            auto_start:true,
            loot_settings:{hold_ammo:true} as LootSetting,
            humans:{
                knock_enabled:false,
                friendly_fire:false,
                drop_inventory:true,
                critical_chance:0.15,
                idle_critical_chance:0.2,
                no_quickswitch:false,
                reload_while_shoot:false,
                hold_ammo:true,
                modifiers:{},
                help_up:{
                    time:7,
                    distance:2,
                },
            },
            score:{
                kill:50,
                damage:0.5,
                win:500,
            },
            stop_delay:2
        }
    }

    abstract create_status():S

    async init(scene:SimulatedScene){
        this.scene=scene
        this.app=scene.app
        scene.mode=this
        this.on_init()
        this.create_info()
        await this.generate_map()
        this.signals.emit(mode_events.map_generated,this.scene.map)

        this.rules.loot_settings.definitions=this.app.definitions
        this.on_initialized()
        this.initialized=true
        this.signals.emit(mode_events.initialized)
    }
    on_init(){}
    on_initialized(){}
    create_info(){
        for(const id of ["general_info","player_info"]){
            const gelo=this.scene.make_gelo(id)
            if(gelo)this.scene.gelo.registry(gelo)
        }
    }

    abstract generate_map():Promise<void>

    get_loot(table:LootTable,settings?:LootAditional):LootData[]{
        return this.loot_tables.get_loot(table,{definitions:this.app.definitions,...(settings??this.rules.loot_settings)})
    }

    get open():boolean{
        return this.initialized&&!this.closed&&!this.finished&&!this.destroyed
    }
    can_connect():boolean{
        return this.open
    }
    can_join():boolean{
        return this.open
    }
    can_start():boolean{
        return this.scene.players.connected().length>0
    }

    can_knock(h:Human):boolean{
        return false
    }
    is_ally(a:Human,b:Human):boolean{
        return false
    }
    is_player(h:Human):boolean{
        return this.scene.players.of(h)!==undefined
    }

    get_spawn_position(h:Human):Vec2|undefined{
        return this.scene.map.get_random_position(h.collider,h.id,h.layer,this.spawn_mode)
    }

    connect(conn:PlayerConn):Player<S>|undefined{
        const old=this.scene.players.get(conn.id)
        if(old)return old
        if(!this.can_connect())return undefined
        const p=new Player<S>(conn,this.create_status())
        this.scene.players.add(p)
        this.on_player_connect(p)
        this.signals.emit(mode_events.player_connect,p)
        return p
    }
    disconnect(conn:PlayerConn){
        const p=this.scene.players.get(conn.id)
        if(!p||!p.connected)return
        p.connected=false
        conn.connected=false
        this.on_player_disconnect(p)
        this.signals.emit(mode_events.player_disconnect,p)
        this.check_finish()
    }
    join(conn:PlayerConn,data:JoinData):Human|undefined{
        const p=this.connect(conn)
        if(!p||p.alive||!this.can_join())return undefined
        p.join=data
        p.name=data.name.length>0?data.name:`${GameConstants.player.defaultName}#${this.scene.players.count}`
        this.on_player_join(p)
        const h=this.spawn_player(p)
        this.signals.emit(mode_events.player_join,p)
        return h
    }
    leave(p:Player<S>){ 
        const h=p.human
        this.scene.players.set_human(p,undefined)
        this.scene.players.remove(p)
        if(h){
            if(!h.destroyed)h.destroy()
        }
        this.signals.emit(mode_events.player_leave,p)
    }

    player_make_gameover(p:Player<S>,win:boolean,_params?:DamageParams):GameOver|undefined{
        const ret:GameOver={
            type:GameOverType.Classic,
            finish_action:FinishAction.Exit,
            win,
            dead:p.human?.dead??false,
            killerID:p.human?.killed_by?.id,
        }
        return ret
    }
    finish_action(p:Player<S>){
        const g=p.gameover
        if(!g)return
        switch(g.finish_action){
            case FinishAction.Exit:
                return
            case FinishAction.Respawn:
                p.gameover=undefined
                this.respawn_player(p)
                break
            case FinishAction.Restart:
            case FinishAction.Custom:
                p.gameover=undefined
                this.on_custom_finish_action(p,g)
                break
        }
        this.signals.emit(mode_events.player_finish_action,p,g)
    }
    on_custom_finish_action(_p:Player<S>,_g:GameOver){}

    spawn_player(p:Player<S>):Human{
        const h=this.scene.add_object(this.scene.make_object(object_instance_type.human),this.spawn_layer,undefined,{
            name:p.name,
            loadout:p.join?.loadout??DefaultHumanLoadout,
        }) as Human
        this.scene.players.set_human(p,h)
        h.on(human_events.damaged,(params:DamageParams,health_damage:number)=>{
            this.scene.players.add_status(p,"damage_taken",health_damage)
            if(params.owner&&params.owner.id!==h.id)this.scene.players.add_status(this.scene.players.of(params.owner.id),"damage",health_damage)
        })
        h.on(human_events.die,(params:DamageParams)=>{
            const g=this.signals.emit_arg_sequence(mode_events.player_make_gameover,this.player_make_gameover(p,false,params),p,params)
            if(!g)return
            p.conn.send_gameover(g)
        })
        this.on_player_spawn(p,h)
        this.signals.emit(mode_events.player_spawn,p,h)

        const pos=this.get_spawn_position(h)
        if(pos)h.position=pos
        return h
    }
    respawn_player(p:Player<S>,delay:number=0){
        const run=()=>{
            if(this.destroyed)return
            if(!this.scene.players.get(p.id)||this.finished)return
            const h=p.human
            if(h&&h.dead){
                h.revive()
                const pos=this.get_spawn_position(h)
                if(pos)h.position=pos
                this.scene.players.set_human(p,h)
            }else if(!h){
                this.spawn_player(p)
            }
            p.gameover=undefined
            this.on_player_respawn(p)
            this.signals.emit(mode_events.player_respawn,p)
        }
        this.app.clock.add_timeout(run,Math.max(delay,0.001))
    }

    get_visible_players(p:Player<S>):VisiblePlayer[]{
        return []
    }

    on_player_connect(_p:Player<S>){}
    on_player_disconnect(p:Player<S>){
        this.leave(p)
    }
    on_player_join(_p:Player<S>){}
    on_player_spawn(_p:Player<S>,_h:Human){}
    on_player_respawn(_p:Player<S>){}

    on_human_knocked(h:Human,params:DamageParams){
        this.signals.emit(mode_events.human_knocked,h,params)
    }
    on_human_die(h:Human,params:DamageParams){
        if(this.rules.humans.drop_inventory&&h.drop_on_death_enabled)h.inventory?.drop_all()
        const p=this.scene.players.of(h)
        const killer=params.owner&&params.owner.id!==h.id?this.scene.players.of(params.owner.id):undefined
        if(killer&&killer.human&&!this.is_ally(h,killer.human)){
            this.scene.players.add_status(killer,"kills",1)
            this.scene.players.add_status(killer,"score",this.rules.score.kill)
        }
        if(p){
            this.scene.players.add_status(p,"deaths",1)
        }
        this.signals.emit(mode_events.human_die,h,params)
        this.check_finish()
    }
    check_finish(){}

    start(force:boolean=false){
        if(this.started)return
        if(!force&&!this.can_start())return
        this.started=true
        this.time=0
        this.on_start()
        this.signals.emit(mode_events.start)
    }
    on_start(){}
    close(){
        if(this.closed)return
        this.closed=true
        this.on_close()
        this.signals.emit(mode_events.closed)
    }
    on_close(){}
    finish(winners:Player<S>[]=[]){
        if(this.finished)return
        this.finished=true
        this.close()
        this.on_finish(winners)
        this.signals.emit(mode_events.finish,winners)
        this.app.clock.add_timeout(()=>{
            for(const w of winners){
                const g=this.signals.emit_arg_sequence(mode_events.player_make_gameover,this.player_make_gameover(w,true),w)
                if(!g)return
                w.conn.send_gameover(g)
            }
            this.app.stop()
        },this.rules.stop_delay)
    }
    on_finish(winners:Player<S>[]){
        for(const w of winners)this.scene.players.add_status(w,"score",this.rules.score.win)
    }
    on_stop(){}

    tick(dt:number){
        if(this.started&&!this.finished){
            this.time+=dt
            for(const p of this.scene.players.living())this.scene.players.add_status(p,"time_alive",dt)
        }
        this.on_tick(dt)
        if(!this.started&&this.rules.auto_start&&this.can_start())this.start()
    }
    on_tick(_dt:number){}

    net_update(){}

    destroy(){
        this.destroyed=true
        this.scene.players.clear()
    }

    spawn_airdrop(position:Vec2,obstacle?:ObstacleDef){
        if(!obstacle)obstacle=this.app.definitions.obstacles.getFromString("airdrop_locked")
        this.scene.add_object(this.scene.make_object(object_instance_type.plane)!,Layers.Normal,undefined,{
            speed: 21,
            obstacle,
            type: 0,
            target_pos:position
        })
    }
    spawn_airstrike(position:Vec2,grenade:GrenadeDef,count:number,radius:number,owner?:SimObject){
        this.scene.add_object(this.scene.make_object(object_instance_type.plane)!,Layers.Normal,undefined,{
            target_pos:position,
            speed: 130,
            grenade,
            count,
            radius,
            owner,
            type: 1
        })
    }

    encode_checkpoint(stream:Stream){
        stream.write_boolean_group(this.started,this.finished,this.closed)
        stream.write_float32(this.time)
        stream.write_array(this.scene.players.list(),(p)=>{
            stream.write_id(p.id)
            stream.write_id(p.human?.id??0)
            stream.write_string(p.name,1)
            stream.write_any(p.status,2,2)
        },2)
    }
    decode_checkpoint(stream:Stream){
        const [started,finished,closed]=stream.read_boolean_group()
        this.started=started
        this.finished=finished
        this.closed=closed
        this.time=stream.read_float32()
        stream.read_array(()=>{
            const id=stream.read_id()
            const human_id=stream.read_id()
            const name=stream.read_string(1)
            const status=stream.read_any(2,2) as S
            const p=this.scene.players.get(id)
            if(!p)return
            p.name=name
            p.status=status
            const h=this.scene.objects.get_object(human_id) as Human|undefined
            this.scene.players.set_human(p,h)
        },2)
    }
}