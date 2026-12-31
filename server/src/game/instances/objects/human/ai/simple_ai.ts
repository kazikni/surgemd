import { random } from "common/engine/core.ts";
import { HumanAI } from "./human_ai.ts";

export class SimpleHumanAI extends HumanAI{
    rotation_speed:number=random.float(-2,2)
    movement_time:number=0

    AI(dt:number){
        this.input.rotation+=this.rotation_speed*dt
        this.input.use_weapon=Math.random()<0.2
        this.input.interact=Math.random()<0.1
        this.movement_time-=dt
        if(this.movement_time<=0){
            this.movement_time=random.float(1,3)
            this.input.movement={dir:random.rad(),scale:1}
        }
    }
}
