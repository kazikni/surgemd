return {
    methods:{
        initialize_mode(){
            return {
                mode:"battle_royale",
                settings:{}
            }
        }
    },
    events:{
        async [level_events.begin](){
            this.cutscene=await this.load_json("cutscenes/begin.jsonc")
            this.character=await this.load_character({path:"../../characters/nick.jsonc"})
        },
        async [level_events.before](){
            const cutscene=[]
            if(this.config.start_question){
                cutscene.push(
                    {type:CutsceneCommandType.SetFrame,frame:"/assets/img/menu/loading_screens/normal.png"},
                    {type:CutsceneCommandType.WaitInput},
                    {type:CutsceneCommandType.SetFrame}
                )
            }
            cutscene.push(...this.make_level_intro())
            await this.show_cutscene(cutscene)
        },
        [level_events.start](){
            for(let i=0;i<99;i++){
                const bot=this.app.players.add_bot(new BasicHumanAI({...BasicHumanAI.skill_level[random.int(9,10)],bravery:random.float(0.1,1),aggression:random.float(0.1,1),greed:random.float(0.1,1),teamwork:random.float(0.1,1),curiosity:random.float(0.1,1)}))
                this.app.players.join(bot,{name:"Bot-1"})
            }
        },
        [level_events.spawn_player](human,first){
            if(this.character)this.apply_character(human,this.character)
        }
    }
}
