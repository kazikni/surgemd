import { gel_events, GELComponent, ParticlesEmitter2D, Stream } from "common/engine/core.ts";
import { ClientParticle2D, SoundController } from "common/engine/web.ts";
import { gelo_instance_type } from "common/scripts/others/constants.ts";
import { GameGELO } from "../../main/gel.ts";

export type CC_Ambient=GameGELO&{
    emitter:ParticlesEmitter2D<ClientParticle2D>
    ambience:SoundController

    ambience_sound:(thunder_storm:number)=>string
    make_emitter():ParticlesEmitter2D<ClientParticle2D>
}

export const cc_ambient:GELComponent<CC_Ambient>={
    id_string:"cc_rain",
    events:{
        [gel_events.bind](){
            this.instance_type=gelo_instance_type.ambient
        },
        [gel_events.registry](){
            this.emitter=this.make_emitter()
            this.ambience=this.app.sounds.create_controller("ambient",`gelo_${this.id}`)
        },
        [gel_events.unregistry](){
            this.emitter.destroyed=true
            this.ambience.destroyed=true
        },
        [gel_events.net_decode](stream:Stream){
        },
        [gel_events.tick](dt:number){
        },
    },
    methods:{

    },
}