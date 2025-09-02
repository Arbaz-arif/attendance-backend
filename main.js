const express = require('express');
//const dbConnect = require('./dbConnect');
const cors = require('cors');
const mongoose = require('mongoose');
const app = express();
const Product = require('./Models/product.model');
const User = require('./Models/User.js');

const productRoute = require('./Routes/product-route.js');
const { verifyAdmin, verifyToken } = require('./middleware/auth.js');

//dbConnect();

//middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cors());

// Routes
app.use("/api/products", productRoute);
app.use("/api/auth", require("./Routes/auth.js"));
app.use("/api/attendance", verifyToken, require("./Routes/attendance.js"));
app.use("/api/admin", verifyAdmin, require("./Routes/admin"));
app.use("/api/holidays", require("./Routes/holidays.js"));
app.use("/api/sessions", verifyToken, require("./Routes/sessions.js"));

app.listen(5000, () => {
    console.log('server is running');
});

app.get('/', (req, res) => {
    res.send('hello pakistan');
});

mongoose.connect("mongodb+srv://arbazarif4:Arbaz454466@backenddb.weji4w9.mongodb.net/Crud-Api?retryWrites=true&w=majority&appName=backendDB")
    .then(() => {
        console.log("Connected to database");
    })
    .catch(() => {
        console.log("database not Connected");
    });