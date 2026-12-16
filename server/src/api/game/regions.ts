import { type ApiServer } from "../server.ts"
import { random } from "common/engine/core.ts"
import { ApiUserDefinition, FindGameData, FindGameResult } from "common/scripts/config/config.ts"
import { Router } from "common/engine/server/server.ts";

export class RegionConnection {
    pending = new Map<number, { resolve: (value: any) => void, reject: (reason: Error) => void, timer: ReturnType<typeof setTimeout> }>()
    next_request_id = 0
    request_timeout = 10000

    constructor(public socket: WebSocket,public user: ApiUserDefinition) {
        socket.addEventListener("message", (e) => {
            const msg = this.handle_message(JSON.parse(e.data))
            if(msg?.response_id!==undefined) {
                const pending = this.pending.get(msg.response_id)
                if (!pending) {
                    return
                }
                this.pending.delete(msg.response_id)
                clearTimeout(pending.timer)
                pending.resolve(msg)
            }
        })
    }

    handle_message(msg:any):any{
        if(msg?.response_id)return msg
        return msg
    }

    send(data: unknown) {
        if (this.socket.readyState !== WebSocket.OPEN) {
            return
        }
        this.socket.send(JSON.stringify(data));
    }
    request(data: any) {
        if (this.socket.readyState !== WebSocket.OPEN) {
            throw new Error("Socket closed")
        }
        return new Promise((resolve, reject) => {
            const id = this.next_request_id++
            const timer = setTimeout(() => {
                this.pending.delete(id)
                reject(new Error("Region request timeout"))
            }, this.request_timeout)
            this.pending.set(id, { resolve, reject, timer })
            this.socket.send(JSON.stringify({
                ...data,
                request_id: id
            }))
        })
    }
    close() {
        for (const p of this.pending.values()) {
            clearTimeout(p.timer)
            p.reject(new Error("Socket closed"))
        }
        this.pending.clear()
    }
}

export class RegionConnections {
    sockets: RegionConnection[] = []
    add(socket: WebSocket, user: ApiUserDefinition) {
        const conn = new RegionConnection(socket, user)
        this.sockets.push(conn)
        socket.addEventListener("close", () => {
            this.remove(conn)
        })
        return conn
    }
    remove(conn: RegionConnection){
        const idx = this.sockets.indexOf(conn)
        if (idx !== -1) {
            this.sockets.splice(idx, 1)
        }
        conn.close()
    }
    get random():RegionConnection|undefined{
        if (this.sockets.length === 0) {
            return undefined
        }
        return this.sockets[random.int(0, this.sockets.length - 1)]
    }
    send(data: unknown) {
        for (const conn of this.sockets) {
            conn.send(data)
        }
    }
    request(data: any) {
        const conn = this.random
        if (!conn) {
            throw new Error("Region offline")
        }
        return conn.request(data)
    }
}

export class RegionManager {
    api: ApiServer

    regions_ws: Record<string, RegionConnections> = {}
    regions: string[] = []

    constructor(api: ApiServer) {
        this.api = api;

        for (const r of api.config.game.regions) {
            if (this.regions_ws[r]) continue;

            this.regions_ws[r] = new RegionConnections();
            this.regions.push(r);
        }
    }

    async find_game(data: FindGameData): Promise<FindGameResult> {
        const region = this.regions_ws[data.region];
        if (!region) {
            return {
                success: false,
                error: "invalid_region"
            };
        }
        try {
            return await region.request({
                type: "find_game",
                config: this.api.modes[data.mode]
            }) as FindGameResult;
        } catch {
            return {
                success: false,
                error: "region_offline"
            };
        }
    }
    validate_game_rules(mode:number,rules:{group_size?:number}):boolean{
        if(!this.api.modes[mode])return false
        if(rules.group_size)return (this.api.modes[mode].settings?.group_size??1)>=rules.group_size
        return true
    }

    get(region: string, allow_create_region = false) {
        if (!this.regions_ws[region] && allow_create_region) {
            this.regions_ws[region] = new RegionConnections();
            this.regions.push(region);
        }

        return this.regions_ws[region];
    }

    routes(router: Router) {
        router.route("/ws", (req) => {
            const result = this.api.server.default_handlers.websocket(req);

            if (!result.socket) {
                return result.response;
            }

            const socket = result.socket;

            let logged = false;

            const timeout = setTimeout(() => {
                if (!logged) {
                    socket.close();
                }
            }, 3000);

            socket.addEventListener("message", (e) => {
                if(logged){
                    return
                }
                const msg = JSON.parse(e.data)
                if (msg.type !== "login") {
                    socket.close();
                    return
                }
                const user=this.api.config.users?.[msg.authentication.user.name]
                if(!user||user.password !== msg.authentication.user.password||!user.permitions?.allow_region){
                    socket.close()
                    return
                }
                const region=this.get(msg.region.name,user.permitions.allow_create_region)
                if(!region){
                    socket.close()
                    return
                }
                logged = true
                clearTimeout(timeout)
                region.add(socket, user)
                socket.send(JSON.stringify({
                    type: "logged"
                }))
            });

            return result.response;
        });
    }
}