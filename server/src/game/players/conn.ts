import { Client, ColorM, DefaultSignals, DynamicStream, GELOEncoder, RectCollider2D, Stream, v2, Vec2 } from "common/engine/core.ts";
import { GELONet, type SimObject } from "../main/base.ts";
import { type Human } from "../instances/objects/human/human.ts";
import { InputActionType, type InputPacket } from "common/scripts/net/input_packet.ts";
import { encode_loading_request, JoinData, type JoinPacket } from "common/scripts/net/main_packet.ts";
import { finish_action_signal, type GameOver, GameoverPacket } from "common/scripts/net/gameover_packet.ts";
import { type Game } from "../main/game.ts";
import { type ServerGELO, type ServerObject } from "../main/scene.ts";
import { type ModeManager } from "../modes/mode_manager.ts";
import { type Player } from "./players.ts";
import { type SI_PlayerInfo } from "../instances/gelo/player_info.ts";
import { type SI_Level } from "../instances/gelo/mode/level.ts";
import { cutscene_end_signal } from "common/scripts/net/level.ts";
import { human_events } from "../instances/objects/human/events.ts";
import { LoadoutPreset } from "common/scripts/definitions/utils.ts";

export const PlayerViewSize=v2(12,7)

export abstract class PlayerConn{
    private static _next_id=1

    id:number
    human?:Human
    player?:Player<any>
    join?:JoinData

    connected:boolean=true
    is_bot:boolean=false
    spectating:boolean=false

    ping_delay:number=0

    ui_colors?:Record<string,number>
    ui_colors_dirty:boolean=false

    constructor(id?:number){
        this.id=id??PlayerConn._next_id++
    }

    get name():string{
        return this.join?.name??""
    }

    set_human(human?:Human){
        this.human=human
        this.spectating=false
        if(human){
            human.on(human_events.loadout_preset,(preset:LoadoutPreset)=>{
                if(preset.colors!==undefined){
                    this.ui_colors={}
                    for(const [k,c] of Object.entries(preset.colors))this.ui_colors[k]=ColorM.hex2number(c)
                    this.ui_colors_dirty=true
                }
            })
        }
    }
    spectate(human?:Human){
        this.human=human
        this.spectating=true
    }

    on_tick(dt:number):void{
        if(this.ping_delay>0)this.ping_delay-=dt
    }
    on_net_update(){
        this.ui_colors_dirty=false
    }

    disconnect(){
        if(!this.connected)return
        this.connected=false
    }

    send_gameover(_g:GameOver){}

    on_input(p:InputPacket){
        if(!this.human||this.human.dead||this.spectating)return
        const info=this.human.scene.gelo.name_id["player_info"] as SI_PlayerInfo|undefined
        for(let i=0;i<p.data.actions.length;i++){
            const a=p.data.actions[i]
            if(a.type===InputActionType.ping){
                const def=this.human.app.definitions.pings.getFromNumberSafe(a.ping)
                if(def&&def.allow_player&&this.ping_delay<=0){
                    info?.add_ping(def,0xffff00,a.position,this)
                    this.ping_delay=0.5
                }
                p.data.actions.splice(i,1)
                i--
            }
        }
        this.human.process_input(p.data)
    }

    on_encode_self(stream:Stream,full:boolean){
        if(!this.human)return
        const colors=(full||this.ui_colors_dirty)&&this.ui_colors!==undefined
        stream.write_boolean_group(full,this.human.actions.dirty,this.human.actions.current_action!==undefined,colors)
        stream.write_float32(this.human.zoom)

        stream.write_uint16(Math.round(this.human.health.value))
        stream.write_uint16(Math.round(this.human.health.max))

        stream.write_uint8(this.human.boost.def.id_number!)
        stream.write_uint16(Math.round(this.human.boost.value))
        stream.write_uint16(Math.round(this.human.boost.max))

        if(this.human.actions.dirty&&this.human.actions.current_action!==undefined)stream.write_float32(this.human.actions.current_delay)

        if(colors)stream.write_string_dict(this.ui_colors!,(c)=>stream.write_uint32(c))
        this.human.inventory.encode_self(stream,full)
    }
}

export class LocalPlayerConn extends PlayerConn{
    constructor(id?:number){
        super(id)
    }
}

export class NetPlayerConn extends PlayerConn{
    game:Game
    client:Client
    username:string=""

    view_objects:ServerObject[]=[]

    full:boolean=true
    last_position:Vec2=v2.zero()

    update:Stream

    constructor(game:Game,client:Client){
        super(client.ID)
        this.game=game
        this.client=client
        this.update=new DynamicStream(128)
    }

    override set_human(human?: Human): void {
        super.set_human(human)
        this.full=true
    }
    override send_gameover(g:GameOver){
        if(this.client.opened)this.client.emit_packet(new GameoverPacket(g))
    }

    on_signal_message(signal:string,message:any){
        switch(signal){
            case finish_action_signal:{
                if(this.player&&this.human)this.human.scene.mode.finish_action(this.player)
                break
            }
            case cutscene_end_signal:{
                if(!this.player||!this.human)break
                (this.human.scene.gelo.name_id["level"] as SI_Level|undefined)?.end_cutscene?.()
                break
            }
        }
    }

    net_update(geloc:GELOEncoder<ServerGELO>,general_stream?:Stream){
        if(!this.client.opened)return
        const sim=this.game.sim
        const clients=this.game.clients
        this.update.clear()

        let id=clients.start_emit_stream("state",this.update)
        if(this.full){
            geloc.encode(this.update,[
                {type:GELONet.General,full:this.full},
                {type:GELONet.Local,full:this.full,args:{player:this}},
            ])
        }else{
            geloc.encode(this.update,[
                {type:GELONet.Local,full:this.full,args:{player:this}},
            ])
        }
        clients.finish_emit_stream(id,this.update)

        id=clients.start_emit_stream("update",this.update)
        this.update.write_boolean_group(this.full)
        if(this.full)this.update.write_uint8(this.game.ntps)

        const center=this.human&&!this.human.destroyed?this.human.position:this.last_position
        this.last_position=v2.clone(center)
        const layer=this.human?.layer??sim.map.default_layer
        const size=v2.dscale(PlayerViewSize,this.human?.zoom??1)
        const objs:SimObject[]=[...Object.values(sim.global_objects),...sim.cells.collider_get_objects_layers(new RectCollider2D(v2.sub(center,size),v2.add(center,size)),[layer-1,layer,layer+1])]
        this.view_objects=sim.objects.encode_list_net(objs,this.view_objects,this.full,this.full,undefined,this.update).last
        this.update.write_id(this.human?.id??0)
        if(this.human){
            this.on_encode_self(this.update,this.full)
        }
        clients.finish_emit_stream(id,this.update)

        this.full=false
        if(general_stream)this.update.write_stream(general_stream)
        this.client.send_stream(this.update)

        this.on_net_update()
    }
}

export class NetPlayerManager{
    game:Game
    conns=new Map<number,NetPlayerConn>()

    start_stream?:Stream
    general_stream?:Stream
    private _geloc?:GELOEncoder<ServerGELO>

    constructor(game:Game){
        this.game=game
    }
    get geloc():GELOEncoder<ServerGELO>{
        return this._geloc??=new GELOEncoder(this.game.sim.gelo)
            .define_group(GELONet.Start,{cache:true})
            .define_group(GELONet.General,{cache:true})
            .define_group(GELONet.Local,{filter:(g,args:{player:NetPlayerConn})=>(g as ServerGELO&{visible_to?:(player:NetPlayerConn)=>boolean}).visible_to?.(args.player)??true})
    }

    tick(dt:number){
        for(const conn of this.conns.values()){
            conn.on_tick(dt)
        }
    }

    connect(client:Client,username:string){
        const game=this.game
        if(!game.initialized||!game.running||!game.sim.mode.can_connect()||this.conns.has(client.ID)){
            client.disconnect()
            return
        }
        const conn=new NetPlayerConn(game,client)
        conn.username=username
        if(!game.sim.mode.connect(conn)){
            client.disconnect()
            return
        }

        client.on("join",(p:JoinPacket)=>{
            this.conns.set(client.ID,conn)
            conn.join=p.data
            try{
                if(conn.human&&!conn.human.dead)return
                const h=game.sim.mode.join(conn,p.data)
                if(!h){
                    client.disconnect()
                    return
                }
                console.log(`[GAME-${game.id}] ${h.name} Joined`)
                conn.full=true
            }catch{
                client.disconnect()
                return
            }
        })
        client.on("input",(p:InputPacket)=>{
            try{
                conn.on_input(p)
            }catch{}
        })
        client.on("signal_message",(signal:string,msg:any)=>conn.on_signal_message(signal,msg))
        client.on(DefaultSignals.DISCONNECT,()=>{
            if(conn.human)console.log(`[GAME-${game.id}] ${conn.human.name} Disconnected`)
            this.conns.delete(client.ID)
            game.sim.mode.disconnect(conn)
            conn.disconnect()
        })

        if(!this.start_stream||this.start_stream.length===0)this.start_encode()
        if(this.start_stream)client.send_stream(this.start_stream)
    }
    bind_mode(mode:ModeManager<any,any>){
    }
    start_encode(){
        if(this.start_stream)this.start_stream.clear()
        else this.start_stream=new DynamicStream(512)

        let id=this.game.clients.start_emit_stream("loading",this.start_stream)
        encode_loading_request(this.game.sim.loading_request,this.game.definitions,this.start_stream)
        this.game.clients.finish_emit_stream(id,this.start_stream)

        id=this.game.clients.start_emit_stream("state",this.start_stream)
        this.geloc.encode(this.start_stream,[{type:GELONet.Start,full:true}])
        this.game.clients.finish_emit_stream(id,this.start_stream)
    }
    general_encode(full=false){
        if(this.general_stream)this.general_stream.clear()
        else this.general_stream=new DynamicStream(512)
        const id=this.game.clients.start_emit_stream("state",this.general_stream)
        this.geloc.encode(this.general_stream,[{type:GELONet.Start,full},{type:GELONet.General,full}])
        this.game.clients.finish_emit_stream(id,this.general_stream)
    }
    net_update(){
        this.general_encode()
        for(const conn of this.conns.values())conn.net_update(this.geloc,this.general_stream)
        this.geloc.net_update()
    }

    clear(){
        this.conns.clear()
    }
}
