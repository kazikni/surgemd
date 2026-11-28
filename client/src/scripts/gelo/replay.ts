import { gel_events } from "common/engine/core.ts";
import { InputEvent } from "common/engine/web.ts";
import { GameGELO } from "../main/gel.ts";

export class ReplayRecorder extends GameGELO{
    _f1?:Function
    constructor(){
        super()
        this.son(gel_events.registry,"on_registry")
    }
    on_registry(){
        this._f1=this.app.input.listener.on("input_event", (e: InputEvent) => {})
    }
    on_unregistry(){
        if(this._f1)this.app.input.listener.off("input_event", this._f1)
    }
}