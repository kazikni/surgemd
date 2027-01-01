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
import { DefaultHumanLoadout } from "../players/players.ts";
import { type VisiblePlayer } from "../instances/gelo/player_info.ts";
import { type SI_GeneralInfo } from "../instances/gelo/general_info.ts";
import { type Group } from "./teams.ts";
import { GameOver, GameOverType } from "common/scripts/net/gameover_packet.ts";

export const mode_events={
    map_generated:"map_generated",
    initialized:"initialized",
    human_join:"human_join",
    human_leave:"human_leave",
    human_spawn:"human_spawn",
    human_respawn:"human_respawn",
    make_gameover:"make_gameover",
    finish_action:"finish_action",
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

export abstract class ModeManager<Settings={}>{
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

    async init(scene:SimulatedScene){
        this.scene=scene
        this.app=scene.app
        scene.mode=this
        this.on_init()
        await this.generate_map()
        this.signals.emit(mode_events.map_generated,this.scene.map)

        this.rules.loot_settings.definitions=this.app.definitions
        this.on_initialized()
        this.initialized=true
        this.signals.emit(mode_events.initialized)
    }
    on_init(){}
    on_initialized(){}
    make_info(...ids:string[]){
        for(const id of ids){
            const gelo=this.scene.make_gelo(id)
            if(gelo)this.scene.gelo.registry(gelo)
        }
    }
    update_name(h:Human){
        ;(this.scene.gelo.name_id["general_info"] as SI_GeneralInfo|undefined)?.add_name(h.id,h.name,h.visual.badge?.id_number)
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
        return false
    }

    can_knock(h:Human):boolean{
        return false
    }
    is_ally(a:Human,b:Human):boolean{
        return false
    }
    get_allies(_h:Human):Human[]{
        return []
    }
    get_group(_h:Human):Group|undefined{
        return undefined
    }
    get_color(_h:Human):number|undefined{
        return undefined
    }
    is_player(h:Human):boolean{
        return true
    }

    get_spawn_position(h:Human):Vec2|undefined{
        return this.scene.map.get_random_position(h.base_collider,h.id,h.layer,this.spawn_mode)
    }

    get_living_humans():Human[]{
        return this.app.players.living
    }

    make_human(data:JoinData):Human|undefined{
        if(!this.can_join())return undefined
        const h=this.scene.add_object(this.scene.make_object(object_instance_type.human),this.spawn_layer,undefined,{
            name:data.name.length>0?data.name:`${GameConstants.player.defaultName}#${this.app.players.count+1}`,
            loadout:data.loadout??DefaultHumanLoadout,
        }) as Human
        h.on(human_events.die,(params:DamageParams)=>this.send_gameover(h,false,params))
        return h
    }
    join(h:Human){
        this.on_human_spawn(h)
        const pos=this.get_spawn_position(h)
        if(pos)h.position=pos
        this.signals.emit(mode_events.human_spawn,h)
        this.on_human_join(h)
        this.signals.emit(mode_events.human_join,h)
    }
    leave(h:Human){
        this.on_human_leave(h)
        this.signals.emit(mode_events.human_leave,h)
        this.check_finish()
    }
    respawn_human(h:Human,delay:number=0){
        this.app.clock.add_timeout(()=>{
            if(this.destroyed||this.finished||!h.dead||!this.app.players.of(h))return
            h.revive()
            const pos=this.get_spawn_position(h)
            if(pos)h.position=pos
            this.on_human_respawn(h)
            this.signals.emit(mode_events.human_respawn,h)
        },Math.max(delay,0.001))
    }

    make_gameover(h:Human,win:boolean,_params?:DamageParams):GameOver|undefined{
        return {
            type:GameOverType.Classic,
            win,
            dead:h.dead,
            killerID:h.killed_by?.id,
        }
    }
    send_gameover(h:Human,win:boolean,params?:DamageParams){
        const g=this.signals.emit_arg_sequence(mode_events.make_gameover,this.make_gameover(h,win,params),h,params)
        if(g)h.emit_event(human_events.gameover,g)
    }

    get_visible_players(_h:Human):VisiblePlayer[]{
        return []
    }

    on_human_join(_h:Human){}
    on_human_spawn(_h:Human){}
    on_human_respawn(_h:Human){}
    on_human_leave(h:Human){
        if(!h.destroyed)h.destroy()
    }
    on_finish_action(_h:Human,_g:GameOver){}

    on_human_knocked(h:Human,params:DamageParams){
        this.signals.emit(mode_events.human_knocked,h,params)
    }
    on_human_die(h:Human,params:DamageParams){
        if(this.rules.humans.drop_inventory&&h.drop_on_death_enabled)h.inventory?.drop_all()
        this.signals.emit(mode_events.human_die,h,params)
        this.check_finish()
    }
    check_finish(){}

    start(force:boolean=false){
        if(this.started)return
        if(!force&&!this.can_start())return
        this.started=true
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
    finish(winners:Human[]=[]){
        if(this.finished)return
        this.finished=true
        this.close()
        this.on_finish(winners)
        this.signals.emit(mode_events.finish,winners)
        this.app.clock.add_timeout(()=>{
            for(const w of winners)this.send_gameover(w,true)
            this.app.stop()
        },this.rules.stop_delay)
    }
    on_finish(_winners:Human[]){}
    on_stop(){}

    tick(dt:number){
        if(!this.started&&this.rules.auto_start&&this.can_start())this.start()
    }
    net_update(){}
    destroy(){
        this.destroyed=true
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
    }
    decode_checkpoint(stream:Stream){
        const [started,finished,closed]=stream.read_boolean_group()
        this.started=started
        this.finished=finished
        this.closed=closed
    }
}