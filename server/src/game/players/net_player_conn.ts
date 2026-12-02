import { type DamageParams } from "../objects/projectile/projectile.ts";
import { Client, DefaultSignals, DynamicStream, GELOEncoder, RectCollider2D, Stream, v2, Vec2 } from "common/engine/core.ts";
import { GELONet, type SimObject } from "../main/base.ts";
import { type Human } from "../objects/human/human.ts";
import { PlayerConn } from "./player_conn.ts";
import { type InputPacket } from "common/scripts/net/input_packet.ts";
import { JoinedPacket, type JoinPacket } from "common/scripts/net/join_packet.ts";
import { GeneralPacket, StartPacket, UpdatePacket } from "common/scripts/net/update_packet.ts";
import { type Game } from "../main/game.ts";
import { type ServerGELO, type ServerObject } from "../main/scene.ts";

export const PlayerViewSize=v2(26,16)

export class NetPlayerConn extends PlayerConn{
    game:Game
    client:Client
    username:string=""

    view_objects:ServerObject[]=[]
    full_update:boolean=true
    self_full:boolean=true
    local_full:boolean=true
    last_position:Vec2=v2.zero()
    send_joined:boolean=false

    stream:DynamicStream=new DynamicStream(512)
    update:UpdatePacket=new UpdatePacket()
    self_stream:DynamicStream=new DynamicStream(128)
    local:GeneralPacket=new GeneralPacket()

    constructor(game:Game,client:Client){
        super(client.ID)
        this.game=game
        this.client=client
        this.update.content=new DynamicStream(128)
    }

    override set_human(human?: Human): void {
        super.set_human(human)
        this.full_update=true
        this.self_full=true
    }
    override on_human_die(_params: DamageParams): void {
        this.spectating=true
    }
    override on_game_finish(win: boolean): void {
        this.client.emit("game_over",{win})
    }

    net_update(general:Stream,geloc:GELOEncoder<ServerGELO>){
        if(!this.client.opened)return
        const sim=this.game.sim
        this.stream.clear()
        this.stream.write_stream(general)

        if(this.send_joined){
            this.send_joined=false
            const jp=new JoinedPacket()
            jp.human_id=this.human?.id??0
            jp.ntps=this.game.ntps
            geloc.encode(jp.gelos,GELONet.Joined,{full:true})
            this.client.manager.encode(jp,this.stream)
        }
        this.local.gelos.clear()
        if(geloc.encode(this.local.gelos,GELONet.Local,{full:this.local_full,args:{player:this}})>0){
            this.client.manager.encode(this.local,this.stream)
        }
        this.local_full=false
        if(this.join){
            const center=this.human&&!this.human.destroyed?this.human.position:this.last_position
            this.last_position=v2.clone(center)
            const layer=this.human?.layer??sim.map.default_layer
            const objs:SimObject[]=[...Object.values(sim.global_objects),...sim.cells.get_objects_layers(new RectCollider2D(v2.sub(center,PlayerViewSize),v2.add(center,PlayerViewSize)),[layer-1,layer,layer+1])]

            this.update.content.clear()
            this.view_objects=sim.objects.encode_list_net(objs,this.view_objects,this.full_update,this.full_update,undefined,this.update.content).last
            this.full_update=false

            const h=this.human
            this.update.active=h?{
                id:h.id,
                spectating:this.spectating,
                knocked:h.knocked,
                health:h.health.value,
                max_health:h.health.max,
                boost:h.boost.value,
                max_boost:h.boost.max,
                boost_def:h.boost.def.id_number??0,
            }:undefined
            this.update.self=undefined
            if(h&&(this.self_full||h.self_dirty)){
                this.self_stream.clear()
                h.encode_self(this.self_stream,this.self_full)
                this.self_full=false
                this.update.self=this.self_stream
            }
            this.client.manager.encode(this.update,this.stream)
        }

        if(this.stream.length>0)this.client.send_stream(this.stream)
    }
}

export class NetPlayerManager{
    game:Game
    conns=new Map<number,NetPlayerConn>()

    start:StartPacket=new StartPacket()
    start_stream:DynamicStream=new DynamicStream(256)
    general:GeneralPacket=new GeneralPacket()
    general_stream:DynamicStream=new DynamicStream(256)
    private _geloc?:GELOEncoder<ServerGELO>

    constructor(game:Game){
        this.game=game
    }
    get geloc():GELOEncoder<ServerGELO>{
        return this._geloc??=new GELOEncoder(this.game.sim.gelo)
            .define_group(GELONet.Start,{cache:true})
            .define_group(GELONet.Joined,{cache:true})
            .define_group(GELONet.General,{cache:true,always:true})
            .define_group(GELONet.Local,{filter:(g,args:{player:NetPlayerConn})=>(g as ServerGELO&{visible_to?:(player:NetPlayerConn)=>boolean}).visible_to?.(args.player)??true})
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
        this.conns.set(client.ID,conn)

        client.on("join",(p:JoinPacket)=>{
            try{
                if(conn.human&&!conn.human.dead)return
                const h=game.sim.mode.join(conn,p.data)
                if(!h){
                    client.disconnect()
                    return
                }
                console.log(`[GAME-${game.id}] ${h.name} Joined`)
                conn.full_update=true
                conn.self_full=true
                conn.local_full=true
                conn.view_objects.length=0
                conn.send_joined=true
            }catch{
                client.disconnect()
                return
            }
        })
        client.on("input",(p:InputPacket)=>{
            try{
                const h=conn.human
                if(!h||h.dead||conn.spectating)return
                h.process_input(p.data)
            }catch{}
        })
        client.on(DefaultSignals.DISCONNECT,()=>{
            if(conn.human)console.log(`[GAME-${game.id}] ${conn.human.name} Disconnected`)
            this.conns.delete(client.ID)
            conn.disconnect()
        })

        this.start.gelos.clear()
        this.geloc.encode(this.start.gelos,GELONet.Start,{full:true})
        this.start_stream.clear()
        client.manager.encode(this.start,this.start_stream)
        client.send_stream(this.start_stream)
    }

    net_update(){
        this.general_stream.clear()
        this.general.gelos.clear()
        const count=this.geloc.encode(this.general.gelos,GELONet.Start)+this.geloc.encode(this.general.gelos,GELONet.Joined)+this.geloc.encode(this.general.gelos,GELONet.General)
        if(count>0)this.game.clients.packets_manager.encode(this.general,this.general_stream)

        for(const conn of this.conns.values())conn.net_update(this.general_stream,this.geloc)

        this.geloc.net_update()
    }

    clear(){
        this.conns.clear()
    }
}
