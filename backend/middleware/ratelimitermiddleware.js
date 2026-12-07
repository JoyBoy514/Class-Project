const ratelimit=require("express-rate-limit")
const limiter=ratelimit({
    windowsMS:1*60*1000,
    limit:5,
    message:{
        success:false,
        message:"To Many Request, try after sometimes"
    },
    standardHeader: "draft-8",
    legacyHeaders:false
})

module.exports=limiter