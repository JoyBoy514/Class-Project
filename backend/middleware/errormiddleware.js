const errormiddleware=(err,req,res,next)=>{
    const statuscode=err.statusCode || 500;
    res.status(statusCode).json*({
        success:false,
        message:err.message || "Internal Server Error"
    })
}
module.exports =errormiddleware;