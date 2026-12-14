import { AdvClientsManager, WorkerSocket } from "common/engine/core.ts";
import { make_packet_manager } from "common/scripts/net/packet_manager.ts";
import { Game } from "../../../../../server/src/game/main/game.ts";
import { type GameConfig } from "common/scripts/config/config.ts";

export interface WorkerGameOptions{
    config?:GameConfig
    tps?:number
    ntps?:number
    p2p?:boolean
}
export type WorkerMessage={
    type:"init"
    options:WorkerGameOptions
}|{
    type:"set_state"
    pause?:boolean
}
let game:Game|undefined
self.addEventListener("message",async (e:MessageEvent)=>{
    const msg=e.data as WorkerMessage
    if(!msg)return
    switch(msg.type){
        case "init":{
            if(game)return
            const clients=new AdvClientsManager(make_packet_manager())
            if(msg.options.p2p??true){
                //clients.host()
            }
            const options=msg.options??{}
            game=new Game({
                tps:options.tps??100,
                ntps:options.ntps??32,
            },clients)
            await game.init(options.config??{mode:"normal"})
            clients.fake_connect_other_s(new WorkerSocket(self as unknown as Worker))
            game.mainloop()
            break
        }
        case "set_state":{
            if(msg.pause!==undefined&&game){
                if(msg.pause){
                    game.clock.time_scale=0
                }else{
                    game.clock.time_scale=1
                }
            }
            break
        }
    }
})
