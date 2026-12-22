return {
    methods:{
        initialize_mode(){
            return {
                mode:"debug",
                settings:{}
            }
        }
    },
    events:{
        async [level_events.spawn_player](player,human,first){
            if(!first)return
            await this.show_cutscene(this.make_level_intro())
        }
    }
}
