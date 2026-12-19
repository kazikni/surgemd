import { ClientsManager, PortSocket, WorkerSocket } from "common/engine/core.ts";
import { make_packet_manager } from "common/scripts/net/packet_manager.ts";
import { Game } from "../../../../../server/src/game/main/game.ts";
import { type GameConfig } from "common/scripts/config/config.ts";

export interface WorkerGameOptions{
    config?:GameConfig
    tps?:number
    ntps?:number
}
export type WorkerMessage={
    type:"init"
    options:WorkerGameOptions
}|{
    type:"set_state"
    pause?:boolean
}|{
    type:"peer"
    port:MessagePort
}
let game:Game|undefined
const clients=new ClientsManager(make_packet_manager())
self.addEventListener("message",async (e:MessageEvent)=>{
    const msg=e.data as WorkerMessage
    if(!msg)return
    switch(msg.type){
        case "init":{
            if(game)return
            const options=msg.options??{}
            game=new Game({
                tps:options.tps??100,
                ntps:options.ntps??32,
            },clients)
            try{
                await game.init(options.config??{mode:"normal"})
            }catch(e){
                console.error(e)
                self.postMessage({type:"init_error"})
                return
            }
            clients.fake_connect_other_s(new WorkerSocket(self as unknown as Worker))
            game.mainloop()
            break
        }
        case "peer":{
            if(!game){
                msg.port.close()
                break
            }
            clients.fake_connect_other_s(new PortSocket(msg.port))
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