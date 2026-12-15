import { Definition } from "../../../engine/core.ts";

export type InstanceDef={
    client?:{
        components?:string[]
    }
    server?:{
        components?:string[]
    }
}&Definition

export function Instances_Default_Init():InstanceDef[]{
    return [
        {
            id_string:"gamemap",
            client:{
                components:[
                    "cc_gamemap",
                ]
            },
            server:{
                components:[
                    "si_gamemap",
                ]
            }
        },
        {
            id_string:"deadzone",
            client:{
                components:[
                    "cc_deadzone",
                ]
            },
            server:{
                components:[
                    "si_deadzone",
                ]
            }
        }
    ]
}