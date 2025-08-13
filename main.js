const express = require('express');
//const dbConnect = require('./dbConnect');
const cors = require('cors');
const mongoose = require('mongoose');
const app = express();
const Product = require('./Models/product.model');
const User = require('./Models/User.js');

const productRoute = require('./Routes/product-route.js');

//dbConnect();

//middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cors());

// Routes
app.use("/api/products", productRoute);
app.use("/api/auth", require("./Routes/auth.js"));
app.use("/api/attendance", require("./Routes/attendace.js"));
app.use("/api/admin", require("./Routes/admin"));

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