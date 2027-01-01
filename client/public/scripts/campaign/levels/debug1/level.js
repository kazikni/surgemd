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
        async [level_events.before](){
            await this.show_cutscene(this.make_level_intro())
        }
    }
}
