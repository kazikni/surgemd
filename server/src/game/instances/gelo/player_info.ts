import { gel_events, Numeric, Stream, v2, type Vec2 } from "common/engine/core.ts";
import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { PingDef } from "common/scripts/definitions/loadout/pings.ts";
import { GELONet, type SimulatedGELO } from "../../main/base.ts";
import { type PlayerConn } from "../../players/conn.ts";
import { type Human } from "../objects/human/human.ts";

export interface PingInstance{
    def:PingDef
    position:Vec2
    color:number
    id:number
}

export interface VisiblePlayer{
    id:number

    position:Vec2

    icon?:number
    icon_scale?:number
    color:number

    dead:boolean
    knocked:boolean
}

export type SI_PlayerInfo=SimulatedGELO&{
    pings:PingInstance[]
    visible_player_addition:Map<number,VisiblePlayer[]>
    ping_visible(ping:PingInstance,player:PlayerConn):boolean
    get_visible_players(player:PlayerConn):VisiblePlayer[]
    add_ping(def:PingDef,color:number,position:Vec2,owner?:PlayerConn):void
}

export const si_player_info:ComponentDef<SI_PlayerInfo>={
    id_string:"si_player_info",
    events:{
        [gel_events.bind](){
            this.name_id="player_info"
            this.net_type=GELONet.Local
            this.pings=[]
            this.visible_player_addition=new Map()
        },
        [gel_events.tick](){
            this.net_dirty=true
        },
        [gel_events.net_update](){
            this.pings.length=0
            this.visible_player_addition.clear()
        },
        [gel_events.net_encode](stream:Stream,full:boolean,args?:{player:PlayerConn}){
            const player=args?.player
            const pings=player?this.pings.filter((p)=>this.ping_visible(p,player)):[]
            const players=player?this.get_visible_players(player):[]
            const group=player?.human&&this.scene.mode.get_group(player.human)
            const has_group=group!==undefined&&(full||group.dirty)
            stream.write_boolean_group(pings.length>0,players.length>0,has_group)
            if(pings.length>0){
                stream.write_array(pings,(p)=>{
                    stream.write_uint16(p.def.id_number!)
                    .write_pos2(p.position)
                    .write_uint32(p.color)
                    .write_id(p.id)
                })
            }
            if(players.length>0){
                stream.write_array(players,(v)=>{
                    stream.write_boolean_group(v.dead,v.knocked,v.icon!==undefined,v.icon_scale!==undefined)
                    stream.write_id(v.id)
                    .write_pos2(v.position)
                    .write_uint32(v.color)
                    if(v.icon!==undefined)stream.write_uint8(v.icon)
                    if(v.icon_scale!==undefined)stream.write_float32(v.icon_scale)
                },2)
            }
            if(has_group){
                stream.write_array(group.humans,(h:Human)=>{
                    stream.write_id(h.id)
                    .write_float(Numeric.clamp(h.health.value/h.health.max,0,1),0,1,1)
                    .write_float(Numeric.clamp(h.boost.value/h.boost.max,0,1),0,1,1)
                    .write_uint8(h.boost.def.id_number!)
                })
            }
        },
    },
    methods:{
        ping_visible(ping:PingInstance,player:PlayerConn){
            if(ping.id===0||ping.id===player.human?.id)return true
            return player.human!==undefined&&this.scene.mode.get_allies(player.human).some((h)=>h.id===ping.id)
        },
        get_visible_players(player:PlayerConn):VisiblePlayer[]{
            const list:VisiblePlayer[]=[]
            if(player.human){
                list.push({
                    id:player.human.id,
                    position:player.human.position,
                    color:player.color,
                    dead:player.human.dead,
                    knocked:player.human.knocked,
                })
                for(const h of this.scene.mode.get_allies(player.human)){
                    list.push({
                        id:h.id,
                        position:h.position,
                        color:this.app.players.humans_conn.get(h.id)?.color??0xffcc00,
                        dead:h.dead,
                        knocked:h.knocked,
                    })
                }
                list.push(...this.scene.mode.get_visible_players(player.human))
                list.push(...(this.visible_player_addition.get(player.human.id)??[]))
            }
            return list
        },

        add_ping(def:PingDef,color:number,position:Vec2,owner?:PlayerConn){
            const id=owner?.human?.id??0
            const ping={
                def,
                position:v2.clone(position),
                id,
                color:color
            }
            if(id!==0){
                for(let i=0;i<this.pings.length;i++){
                    if(this.pings[i].id===id){
                        this.pings.splice(i,1)
                        break
                    }
                }
            }
            this.pings.push(ping)
        },
    }
}
