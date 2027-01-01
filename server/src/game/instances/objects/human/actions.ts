import { v2 } from "common/engine/core.ts";
import { ActionsType } from "common/scripts/others/constants.ts";
import { InventoryAction } from "./inventory/inventory.ts";
import { type Human } from "./human.ts";

export class HelpupAction extends InventoryAction<Human>{
    type:number=ActionsType.Helpup
    delay:number
    human:Human
    constructor(human:Human){
        super()
        this.human=human
        this.delay=human.scene.mode.rules.humans.help_up.time
        this.action_speed=0.35
    }
    override on_begin(user:Human){
        this.human.actions.cancel()
        this.human.actions.play(new BeingHelpupAction(user))
    }
    override on_cancel(_user:Human){
        if(this.human.being_helped)this.human.actions.cancel()
    }
    on_execute(_user:Human){
        this.human.help_up()
    }
    override update(user:Human,_dt:number){
        if(!this.human.being_helped||this.human.layer!==user.layer||v2.distance(user.position,this.human.position)>user.scene.mode.rules.humans.help_up.distance)user.actions.cancel()
    }
}
export class BeingHelpupAction extends InventoryAction<Human>{
    type:number=ActionsType.BeingHelpup
    delay:number
    helper:Human
    constructor(helper:Human){
        super()
        this.helper=helper
        this.delay=helper.scene.mode.rules.humans.help_up.time
    }
    override on_cancel(_user:Human){
        if(this.helper.actions.current_action instanceof HelpupAction)this.helper.actions.cancel()
    }
    on_execute(_user:Human){}
}
