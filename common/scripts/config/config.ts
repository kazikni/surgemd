import { type HostConfig } from "../../engine/core.ts";
import { KSPRResolutionDefinition, type KSPRDefinition } from "../../engine/core/lang/kspr.ts";
import { ConnectionLimitConfig } from "../../engine/core/definition/definitions.ts";

export interface GameLevelConfig{
    path:string
    start_question?:any
    apply?:any
}
export interface GameConfig{
    mode?:string
    level?:GameLevelConfig
    settings?:any
    name?:string
}
export interface GamePlayOption{
    name?:string
    tname?:string
    content?:GameConfig[]
}
export interface GameDebugOptions{
    debug_menu:boolean
    dead_zone?:{
        time_speed:number
    }
}
export interface PlayTimeCurrent{
    day:number
    hour:number
    duration?:number
}
export interface PlayTimeConfig{
    week_days:number[]
    hour:number
    duration:number
}
export interface ApiSettings{
    game_version:string
    regions:string[]
    play_options:GamePlayOption[]
    database:{
        enabled:boolean
    }
    playtime?:{
        config:PlayTimeConfig
        current:PlayTimeCurrent
    }
}
export interface FindGameData{
    region:string
    mode:number
    token?:string
}
export type FindGameResult={
    success:true
    address:string
    token?:string
}|{
    success:false
    error:string
}
export type ApiUserDefinition={
    password:string
    permitions?:{
        allow_moderate?:boolean // Ban, Unban, Kick
        allow_region?:boolean // Give Region Access
        allow_database?:boolean // Give Access To Database
        allow_create_region?:boolean
    }
}
export interface ApiServerConfig{
    host: HostConfig
    users?: Record<string,ApiUserDefinition>
    game:{
        regions:string[]
        ice:RTCIceServer[]
        play_options:GamePlayOption[]
        play_time?:PlayTimeConfig
    }
    debug?:{
        error_file?:string
        disable_error_file?:boolean
    }
    database?:{
        enabled?: boolean
        statistic?: boolean
        files?: {
            accounts?: string
            forum?: string
            statistic?: string
        }
    }
}
export interface GameServerConfig{
    host: HostConfig

    max_games: number
    use_workers: boolean
    ntps:number
    tps:number

    limiter:ConnectionLimitConfig
    region?:{
        name:string
        ip:string
        port?:number
        ssl?:boolean
    }
    authentication?:{
        server:string
        user:{
            name:string
            password:string
        }
    }
    debug:GameDebugOptions
}
export interface ViteServerConfig{
    port:number
    allowed_hosts?:true|string[]
    kspr:{
        sheets:Record<string,KSPRDefinition>
        resolutions:KSPRResolutionDefinition[]
    }
}
export interface ConfigType{
    api: ApiServerConfig
    game: GameServerConfig
    vite: ViteServerConfig
}
export function ZeroApiServerConfig():ApiServerConfig{
    return {
        host:{
            port:-1
        },
        database:{
            enabled:false,
            statistic:false,
            files:{
                accounts:"",
                forum:"",
                statistic:"",
            },
        },
        game:{
            regions:[],
            ice:[],
            play_options:[],
        }
    }
}
export function ZeroGameServerConfig():GameServerConfig{
    return {
        debug:{
            debug_menu:true,
        },
        host:{
            port:-1,
        },
        tps:100,
        ntps:32,
        max_games:1,
        use_workers:false,
        limiter:{
            enabled:false,
            maxConnections:5,
            windowMs:60000,
        }
    }
}
export function ZeroConfig():ConfigType{
    return {
        api:ZeroApiServerConfig(),
        game:ZeroGameServerConfig(),
        vite:{
            port:3000,
            allowed_hosts:true,
            kspr:{
                resolutions:[],
                sheets:{},
            },
        }
    }
}

export const game_version="Beta-1.0"

export const FinalCredits=[
    {
        role: "Created by",
        users: "Kazikni / Hugo Mendonça Santana"
    },
    {
        role: "Programmed by",
        users: "@kazikni"
    },
    {
        role: "Game Design / Graphics",
        users: [
            "@kazikni",
            "@cheerfulbull_29688",
            "@wowcps_01_37746",
            "@endermanking",
            "@littlethief69",
            "Suroi.io",
            "Surviv.io",
            "Survev.io"
        ]
    },

    {
        role: "Menu Design",
        users: [
            "@kazikni",
            "@namerio"
        ]
    },

    {
        role: "Sound Design",
        users: [
            "@kazikni",
            "@teardwop",
            "Surviv.io",
            "Suroi.io",
            "Free Sounds on the web",
            "Half-Life",
            "Postal 2",
            "Fortnite"
        ]
    },

    {
        role: "Music",
        users: [
            "@showusmusic",
            "@rivals2444",
            "Chillpeach",
            "Wreckfest",
            "Super Chicken Jumper",
            "I Wanna Be the Guy",
            "Various YouTube music",
            "NoCopyrightSounds",
            "Hotline Miami 2",
            "Five Nights at Freddy's",
            "StickFight the Game"
        ]
    },

    {
        role: "Lore",
        users: "@kazikni"
    },

    {
        role: "Additional Art",
        users: [
            "@kazikni",
            "@sentido_ss",
            "@bien.star",
            "@paoagiota4740"
        ]
    },

    {
        role: "Videos / Trailers",
        users: [
            "@kazikni",
            "@rapxtor_yt"
        ]
    },

    {
        role: "Discord Server",
        users: [
            "@kazikni",
            "@Zahirralt2"
        ]
    },
    {
        role: "Inspirations",
        users: [
            "Surviv.io",
            "Hotline Miami 1 & 2",
            "Suroi.io",
            "Pixel Gun 3D",
            "Fortnite"
        ]
    },
    {
        role: "Special Thanks",
        users: [
            "Justin Kim and Nick Clark",
            "@hasanger",
            "@1092384",
            "@sloistice",
            "@mamoun0",
            "@leia_uwu",
            "@guiz3rabrr2466._24385",
            "@jgpow",
            "Everyone who played",
        ]
    }
]