import { HideElement, ShowElement, UIModule, type UIRoot } from "common/engine/web.ts";
import { type Application } from "../../main/app.ts";
import { type ActiveHuman } from "../../instances/objects/human/active_human.ts";

export abstract class HumanUIModule extends UIModule<Application>{
    human?:ActiveHuman
    element?:HTMLElement

    override init(app:Application,root:UIRoot<Application>){
        super.init(app,root)
        if(this.element)HideElement(this.element)
    }
    override update(dt:number){
        if(this.human)this.on_update(dt)
    }
    activate(human:ActiveHuman){
        if(this.human===human)return
        if(this.human)this.deactivate()
        this.human=human
        if(this.element)ShowElement(this.element)
        this.on_activate()
    }
    deactivate(){
        if(!this.human)return
        this.on_deactivate()
        this.human=undefined
        this.clear()
        if(this.element)HideElement(this.element)
    }
    on_activate(){}
    on_deactivate(){}
}
