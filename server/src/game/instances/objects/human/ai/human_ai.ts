import { type InputData } from "common/scripts/net/input_packet.ts";
import { type BotPlayerConn } from "../../../../players/conn.ts";
import { type SimulatedScene } from "../../../../main/base.ts";
import { type Human } from "../human.ts";

export abstract class HumanAI{
    conn!:BotPlayerConn
    enabled:boolean=true
    tick_interval:number=1

    input:InputData={
        movement:{dir:0,scale:0},
        rotation:0,
        distance_to_aim:0,
        automatic:false,
        use_weapon:false,
        alt_use_weapon:false,
        interact:false,
        cancel:false,
        reload:false,
        swap_guns:false,
        actions:[],
    }

    get human():Human{
        return this.conn.human!
    }
    get scene():SimulatedScene{
        return this.human.scene
    }

    start(conn:BotPlayerConn){
        this.conn=conn
        this.on_start()
        if(conn.human)this.set_human(conn.human)
    }
    stop(){
        this.on_stop()
        this.reset_input()
    }
    set_human(human:Human){
        this.reset_input()
        this.input.rotation=human.input.rotation
        this.on_human(human)
    }
    reset_input(){
        this.input.movement.scale=0
        this.input.use_weapon=false
        this.input.alt_use_weapon=false
        this.clear_actions()
    }
    clear_actions(){
        this.input.interact=false
        this.input.cancel=false
        this.input.reload=false
        this.input.swap_guns=false
        this.input.actions.length=0
    }

    on_start(){}
    on_stop(){}
    on_human(_human:Human){}

    abstract AI(dt:number):void
}
