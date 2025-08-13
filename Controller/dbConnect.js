const mongoose = require('mongoose');

const dbConnect = () => {
    const connectionParams = { useNewUrlParser: true };
    mongoose.connect(process.env.DB, connectionParams);
    
    mongoose.connection.on("connected", () => {
        console.log("Database Connected Successfully");
    });
    
    mongoose.connection.on("error", (error) => {
        console.log("Failed to Connect " + error);
    });
    
    mongoose.connection.on("disconnected", () => {
        console.log("Database Disconnected");
    });
};

module.exports = dbConnect;