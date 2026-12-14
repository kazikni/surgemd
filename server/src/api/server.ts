import { ApiServerConfig, ApiSettings, game_version, GameConfig } from "common/scripts/config/config.ts";
import { GroupManager } from "./game/groups.ts";
import { RegionManager } from "./game/regions.ts";
import { Server, server_factory } from "common/engine/server/server.ts";
import { RoomsManager } from "./game/room.ts";
export class ApiServer {
    server: Server
    groups = new GroupManager(this)
    rooms = new RoomsManager(this)
    regions = new RegionManager(this)

    modes:GameConfig[]=[]

    api_public!:ApiSettings
    api_public_s:string="{}"

    play_time?:{
        last_playtime?:number
        current_time?:number
        day:number
        hour:number
    }
    constructor(server:server_factory,public config: ApiServerConfig){
        this.server = new server(
            config.host.port,
            config.host.ssl,
            config.host.cert,
            config.host.key
        )

        this.modes=[]
        this.update_settings()
        this.routes()

        if(this.config.game.play_time){
            this.play_time={
                day:-1,
                hour:-1
            }
        }
    }
    can_play():boolean{
        return !this.play_time||this.play_time.current_time!==undefined
    }
    update_settings(){
        this.modes.length=0
        for(const p of this.config.game.play_options){
            for(const m of p.content??[]){
                this.modes.push(m)
            }
        }
        this.api_public={
            game_version:game_version,
            database:{
                enabled:this.config.database?.enabled!==undefined?this.config.database.enabled:false,
            },
            play_options:this.config.game.play_options,
            regions:this.regions.regions,
            playtime:this.play_time?{
                config:this.config.game.play_time!,
                current:{
                    day:this.play_time.day,
                    hour:this.play_time.hour,
                    duration:this.play_time.current_time
                }
            }:undefined
        }
        this.api_public_s=JSON.stringify(this.api_public)
    }
    routes(){
        this.server.route("/get-public", () => {
            return this.server.default_handlers.cors(this.server.default_handlers.no_cache(new Response(this.api_public_s)))
        })
        this.server.route("/find-game", async (req) => {
            if(req.method !== "POST"){
                return new Response(null,{status:503})
            }
            if(!this.can_play())return new Response("You Cant Play Now",{status:204})
            const body = await req.json()
            const game=await this.regions.find_game(body)
            return this.server.default_handlers.cors(this.server.default_handlers.no_cache(Response.json(game??{})))
        })
        this.groups.routes(this.server.router("groups"))
        this.rooms.routes(this.server.router("rooms"))
        this.regions.routes(this.server.router("regions"))
    }

    last_frame_time:number=0
    tick(){
        const dt=(performance.now()-this.last_frame_time)/1000
        this.update_settings()

        if(this.play_time&&this.config.game.play_time){
            if(this.play_time?.current_time===undefined){
                const now = new Date()
                const week_day = now.getDay()
                const hour = now.getHours()
                this.play_time.day=week_day
                this.play_time.hour=hour
                if(this.config.game.play_time.hour===hour&&this.config.game.play_time.week_days.includes(week_day)){
                    this.play_time.current_time=this.config.game.play_time.duration
                    this.play_time.last_playtime=performance.now()
                    console.log("[API] Playtime Started")
                }
            }else{
                this.play_time.current_time-=dt
                if(this.play_time.current_time<=0){
                    this.play_time.current_time=undefined
                    console.log("[API] Playtime Fineshed")
                }
            }
        }

        this.last_frame_time = performance.now()
    }
    async log_server_error(error: unknown, context?: string) {
        if(this.config.debug?.disable_error_file)return
        const time = new Date().toISOString()

        let stack: string

        if (error instanceof Error) {
            stack = error.stack ?? `${error.name}: ${error.message}`
        } else {
            stack = String(error)
        }

        const content =
`============================================================
[${time}]
${context ? `Context: ${context}\n` : ""}
${stack}
============================================================
`

        /*try {
            await this.(
                this.config.debug?.error_file??"database/error.log",
                content,
                {
                    append: true,
                    create: true,
                }
            )
        } catch (logError) {
            console.error("[SERVER] Failed to write error.log:", logError)
            console.error("[SERVER] Original error:", error)
        }*/

        console.error(`[SERVER] ${context ?? "Error"}:`, error)
    }
    run(){
        try{
            this.server.run()
            setInterval(this.tick.bind(this),1000)
        }catch(e){
            this.log_server_error(e,"Error Catch")
        }
    }
}