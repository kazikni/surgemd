import { Definition, GELComponent } from "../../../engine/core.ts";

export type ComponentDef<T=any>={
    factory?:()=>GELComponent<T>
}&GELComponent<T>&Definition
export type InstanceDef={
    client?:{
        components?:(string|ComponentDef)[]
    }
    server?:{
        components?:(string|ComponentDef)[]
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
        },

        {
            id_string:"ambient",
            client:{
                components:[
                    "cc_ambient",
                ]
            },
            server:{
                components:[
                    "si_ambient",
                ]
            }
        },
        {
            id_string:"rain",
            client:{
                components:[
                    "cc_rain",
                ]
            },
            server:{
                components:[
                    "si_rain",
                ]
            }
        },
        {
            id_string:"snow_rain",
            client:{
                components:[
                    "cc_rain",
                ]
            },
            server:{
                components:[
                    "si_snow_rain",
                ]
            }
        },
    ]
}