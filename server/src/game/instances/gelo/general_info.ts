import { type MapZone } from "common/scripts/definitions/loadout/pings.ts";
import { type PlayerConn } from "../../players/conn.ts";
import { type ComponentDef } from "common/scripts/definitions/main/instances.ts";
import { GELONet, type SimulatedGELO } from "../../main/base.ts";
import { gel_events, type Stream } from "common/engine/core.ts";

export interface GeneralInfoZone{
    zone:MapZone
    filter?:(player:PlayerConn)=>boolean
}

export type SI_GeneralInfo=SimulatedGELO&{
    names:Record<number,{name:string,badge?:number}>
    names_dirty:number[]

    zones:GeneralInfoZone[]
    zones_dirty:boolean

    add_zone(zone:MapZone,filter?:(player:PlayerConn)=>boolean):MapZone
    remove_zone(id:number):void

    add_name(id:number,name:string,badge?:number):void
}

export const si_general_info:ComponentDef<SI_GeneralInfo>={
    id_string:"si_general_info",
    events:{
        [gel_events.bind](){
            this.name_id="general_info"
            this.net_type=GELONet.General
            this.names={}
            this.names_dirty=[]

            this.zones=[]
            this.zones_dirty=false
        },
        [gel_events.net_update](){
            this.names_dirty.length=0
            this.zones_dirty=false
        },
        [gel_events.net_encode](stream:Stream,full:boolean){
            const names=this.names_dirty.length>0||full
            const zones=full||this.zones_dirty
            stream.write_boolean_group(names,zones)
            if(names){
                const list=full?this.names:Object.fromEntries(this.names_dirty.map((id)=>[id,this.names[id]]))
                stream.write_number_dict(list,(n)=>{
                    stream.write_string(n.name,1)
                    stream.write_uint16(n.badge??0)
                },2)
            }
            if(zones)stream.write_array(this.zones,(e:GeneralInfoZone)=>{
                const z=e.zone
                stream.write_boolean_group(z.icon!==undefined)
                stream.write_id(z.id)
                .write_pos2(z.position)
                .write_float32(z.radius)
                .write_uint32(z.color)
                if(z.icon!==undefined)stream.write_string(z.icon)
            })
        }
    },
    methods:{
        add_zone(zone:MapZone,filter?:(player:PlayerConn)=>boolean){
            this.remove_zone(zone.id)
            this.zones.push({zone,filter})
            this.zones_dirty=true
            this.net_dirty=true
            return zone
        },
        remove_zone(id:number){
            const i=this.zones.findIndex((z)=>z.zone.id===id)
            if(i===-1)return
            this.zones.splice(i,1)
            this.zones_dirty=true
            this.net_dirty=true
        },
        add_name(id:number,name:string,badge?:number){
            this.names[id]={name,badge}
            this.names_dirty.push(id)
            this.net_dirty=true
        }
    }
}