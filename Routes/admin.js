const express = require("express");
const Attendance = require("../Models/Attendace");
const User = require("../Models/User");
const router = express.Router();

// Middleware to check if user is admin (you can add this later)
// const requireAdmin = (req, res, next) => {
//   if (req.user && req.user.role === 'admin') {
//     next();
//   } else {
//     res.status(403).json({ message: "Admin access required" });
//   }
// };

// Get all users with their profiles
router.get("/users", async (req, res) => {
  try {
    const { page = 1, limit = 100, search, role, department } = req.query;
    
    let query = {};
    
    // Search functionality
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { department: { $regex: search, $options: 'i' } }
      ];
    }
    
    // Filter by role
    if (role) {
      query.role = role;
    }
    
    // Filter by department
    if (department) {
      query.department = department;
    }
    
    const skip = (page - 1) * limit;
    
    const users = await User.find(query)
      .select('-password')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const totalUsers = await User.countDocuments(query);
    
    console.log(`Admin fetched ${users.length} users (page ${page})`);
    
    res.json({
      users,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(totalUsers / limit),
        totalUsers,
        hasNextPage: page * limit < totalUsers,
        hasPrevPage: page > 1
      }
    });
  } catch (error) {
    console.error("Error fetching users:", error);
    res.status(500).json({ message: "Failed to fetch users", error: error.message });
  }
});

// Get user profile by ID
router.get("/users/:id", async (req, res) => {
  try {
    const { id } = req.params;
    
    if (!id || id === 'undefined') {
      return res.status(400).json({ message: "Valid user ID is required" });
    }
    
    const user = await User.findById(id).select('-password');
    
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    
    console.log(`Admin fetched user profile: ${user.name} (${id})`);
    res.json(user);
  } catch (error) {
    console.error("Error fetching user profile:", error);
    if (error.name === 'CastError') {
      return res.status(400).json({ message: "Invalid user ID format" });
    }
    res.status(500).json({ message: "Failed to fetch user profile", error: error.message });
  }
});

// Update user profile
router.put("/users/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, role, department, position, phone, address } = req.body;
    
    if (!id || id === 'undefined') {
      return res.status(400).json({ message: "Valid user ID is required" });
    }
    
    // Validate required fields
    if (!name || !email) {
      return res.status(400).json({ message: "Name and email are required" });
    }
    
    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ message: "Invalid email format" });
    }
    
    // Validate role
    if (role && !['user', 'admin'].includes(role)) {
      return res.status(400).json({ message: "Invalid role. Must be 'user' or 'admin'" });
    }
    
    // Check if email already exists for another user
    const existingUser = await User.findOne({ email, _id: { $ne: id } });
    if (existingUser) {
      return res.status(400).json({ message: "Email already exists for another user" });
    }
    
    const updateData = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      ...(role && { role }),
      ...(department && { department: department.trim() }),
      ...(position && { position: position.trim() }),
      ...(phone && { phone: phone.trim() }),
      ...(address && { address: address.trim() })
    };
    
    const updatedUser = await User.findByIdAndUpdate(
      id, 
      updateData, 
      { new: true, runValidators: true }
    ).select('-password');
    
    if (!updatedUser) {
      return res.status(404).json({ message: "User not found" });
    }
    
    console.log(`Admin updated user: ${updatedUser.name} (${id})`);
    res.json({ 
      message: "User updated successfully", 
      user: updatedUser 
    });
  } catch (error) {
    console.error("Error updating user:", error);
    if (error.name === 'CastError') {
      return res.status(400).json({ message: "Invalid user ID format" });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: "Validation error", error: error.message });
    }
    res.status(500).json({ message: "Failed to update user", error: error.message });
  }
});

// Delete user
router.delete("/users/:id", async (req, res) => {
  try {
    const { id } = req.params;
    
    if (!id || id === 'undefined') {
      return res.status(400).json({ message: "Valid user ID is required" });
    }
    
    // Check if user exists
    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    
    // Prevent admin from deleting themselves
    if (req.user && req.user.id === id) {
      return res.status(400).json({ message: "Cannot delete your own account" });
    }
    
    // Check if user has attendance records
    const attendanceCount = await Attendance.countDocuments({ userId: id });
    if (attendanceCount > 0) {
      return res.status(400).json({ 
        message: "Cannot delete user with existing attendance records. Please delete attendance records first.",
        attendanceCount
      });
    }
    
    await User.findByIdAndDelete(id);
    console.log(`Admin deleted user: ${user.name} (${id})`);
    
    res.json({ message: "User deleted successfully" });
  } catch (error) {
    console.error("Error deleting user:", error);
    if (error.name === 'CastError') {
      return res.status(400).json({ message: "Invalid user ID format" });
    }
    res.status(500).json({ message: "Failed to delete user", error: error.message });
  }
});

// Get all attendance records (admin view)
router.get("/attendance", async (req, res) => {
  try {
    const { page = 1, limit = 50, userId, status, date, month, year, search } = req.query;
    
    let query = {};
    
    // Filter by user ID if provided
    if (userId && userId !== 'undefined') {
      query.userId = userId;
    }
    
    // Filter by status if provided
    if (status && status !== 'all') {
      query.status = status.toLowerCase();
    }
    
    // Filter by specific date if provided
    if (date) {
      query.date = date;
    }
    
    // Filter by month/year if provided
    if (month && year) {
      const startDate = `${year}-${month.padStart(2, '0')}-01`;
      const endDate = `${year}-${month.padStart(2, '0')}-31`;
      query.date = { $gte: startDate, $lte: endDate };
    }
    
    // Search functionality
    if (search) {
      // This will search in populated user fields
      // We'll handle this after populating
    }
    
    const skip = (page - 1) * limit;
    
    let attendanceQuery = Attendance.find(query)
      .populate('userId', 'name email role department')
      .sort({ date: -1, createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const attendanceRecords = await attendanceQuery;
    
    // Apply search filter after populating
    let filteredRecords = attendanceRecords;
    if (search) {
      filteredRecords = attendanceRecords.filter(record => 
        record.userId?.name?.toLowerCase().includes(search.toLowerCase()) ||
        record.userId?.email?.toLowerCase().includes(search.toLowerCase()) ||
        record.userId?.department?.toLowerCase().includes(search.toLowerCase())
      );
    }
    
    const totalRecords = await Attendance.countDocuments(query);
    
    console.log(`Admin fetched ${filteredRecords.length} attendance records (page ${page})`);
    
    res.json({
      records: filteredRecords,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(totalRecords / limit),
        totalRecords,
        hasNextPage: page * limit < totalRecords,
        hasPrevPage: page > 1
      }
    });
  } catch (error) {
    console.error("Error fetching attendance records:", error);
    res.status(500).json({ message: "Failed to fetch attendance records", error: error.message });
  }
});

// Get attendance statistics for all users
router.get("/attendance/stats", async (req, res) => {
  try {
    const { month, year, department } = req.query;
    
    if (!month || !year) {
      return res.status(400).json({ message: "Month and year are required" });
    }
    
    const startDate = `${year}-${month.padStart(2, '0')}-01`;
    const endDate = `${year}-${month.padStart(2, '0')}-31`;
    
    console.log(`Admin fetching attendance stats for ${month}/${year}`);
    
    // Build user query
    let userQuery = {};
    if (department) {
      userQuery.department = department;
    }
    
    // Get all users (with optional department filter)
    const users = await User.find(userQuery).select('name email role department');
    
    // Get all attendance records for the month
    const attendanceRecords = await Attendance.find({
      date: { $gte: startDate, $lte: endDate }
    }).populate('userId', 'name email role department');
    
    // Calculate statistics
    const stats = {
      month: parseInt(month),
      year: parseInt(year),
      totalUsers: users.length,
      totalRecords: attendanceRecords.length,
      overallStats: {
        present: attendanceRecords.filter(r => r.status === 'present').length,
        absent: attendanceRecords.filter(r => r.status === 'absent').length,
        leave: attendanceRecords.filter(r => r.status === 'leave').length,
        late: attendanceRecords.filter(r => r.status === 'late').length
      },
      userStats: []
    };
    
    // Calculate stats for each user
    for (const user of users) {
      const userRecords = attendanceRecords.filter(r => r.userId._id.toString() === user._id.toString());
      
      const presentDays = userRecords.filter(r => r.status === 'present').length;
      const absentDays = userRecords.filter(r => r.status === 'absent').length;
      const leaveDays = userRecords.filter(r => r.status === 'leave').length;
      const lateDays = userRecords.filter(r => r.status === 'late').length;
      const totalDays = presentDays + absentDays + leaveDays + lateDays;
      
      const totalLateMinutes = userRecords
        .filter(r => r.isLate)
        .reduce((total, r) => total + (r.lateMinutes || 0), 0);
      
      stats.userStats.push({
        userId: user._id,
        userName: user.name,
        userEmail: user.email,
        userRole: user.role,
        department: user.department,
        presentDays,
        absentDays,
        leaveDays,
        lateDays,
        totalDays,
        totalLateMinutes,
        averageLateMinutes: lateDays > 0 ? Math.round(totalLateMinutes / lateDays) : 0,
        attendanceRate: totalDays > 0 ? Math.round(((presentDays + lateDays) / totalDays) * 100) : 0
      });
    }
    
    // Sort users by attendance rate (descending)
    stats.userStats.sort((a, b) => b.attendanceRate - a.attendanceRate);
    
    console.log(`Admin generated attendance stats for ${month}/${year}: ${stats.userStats.length} users`);
    
    res.json(stats);
  } catch (error) {
    console.error("Error generating attendance stats:", error);
    res.status(500).json({ message: "Failed to generate attendance statistics", error: error.message });
  }
});

// Get attendance summary for a specific user
router.get("/attendance/user/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const { month, year } = req.query;
    
    if (!userId || userId === 'undefined') {
      return res.status(400).json({ message: "Valid user ID is required" });
    }
    
    if (!month || !year) {
      return res.status(400).json({ message: "Month and year are required" });
    }
    
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    
    const startDate = `${year}-${month.padStart(2, '0')}-01`;
    const endDate = `${year}-${month.padStart(2, '0')}-31`;
    
    const attendanceRecords = await Attendance.find({
      userId,
      date: { $gte: startDate, $lte: endDate }
    }).sort({ date: 1 });
    
    const presentDays = attendanceRecords.filter(r => r.status === 'present').length;
    const absentDays = attendanceRecords.filter(r => r.status === 'absent').length;
    const leaveDays = attendanceRecords.filter(r => r.status === 'leave').length;
    const lateDays = attendanceRecords.filter(r => r.status === 'late').length;
    const totalDays = presentDays + absentDays + leaveDays + lateDays;
    
    const totalLateMinutes = attendanceRecords
      .filter(r => r.isLate)
      .reduce((total, r) => total + (r.lateMinutes || 0), 0);
    
    const summary = {
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department
      },
      month: parseInt(month),
      year: parseInt(year),
      presentDays,
      absentDays,
      leaveDays,
      lateDays,
      totalDays,
      totalLateMinutes,
      averageLateMinutes: lateDays > 0 ? Math.round(totalLateMinutes / lateDays) : 0,
      attendanceRate: totalDays > 0 ? Math.round(((presentDays + lateDays) / totalDays) * 100) : 0,
      records: attendanceRecords
    };
    
    console.log(`Admin fetched attendance summary for user: ${user.name} (${userId})`);
    res.json(summary);
  } catch (error) {
    console.error("Error fetching user attendance summary:", error);
    if (error.name === 'CastError') {
      return res.status(400).json({ message: "Invalid user ID format" });
    }
    res.status(500).json({ message: "Failed to fetch user attendance summary", error: error.message });
  }
});

// Update attendance record (admin override)
router.put("/attendance/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { status, checkInTime, checkOutTime, notes, isLate, lateMinutes } = req.body;
    
    if (!id || id === 'undefined') {
      return res.status(400).json({ message: "Valid attendance record ID is required" });
    }
    
    const existingAttendance = await Attendance.findById(id);
    if (!existingAttendance) {
      return res.status(404).json({ message: "Attendance record not found" });
    }
    
    // Validate status if provided
    if (status) {
      const validStatuses = ['present', 'absent', 'leave', 'late'];
      if (!validStatuses.includes(status.toLowerCase())) {
        return res.status(400).json({ 
          message: "Invalid status. Must be one of: present, absent, leave, late" 
        });
      }
    }
    
    // Validate time format if provided
    if (checkInTime && !/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(checkInTime)) {
      return res.status(400).json({ message: "Invalid check-in time format. Use HH:MM format" });
    }
    
    if (checkOutTime && !/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(checkOutTime)) {
      return res.status(400).json({ message: "Invalid check-out time format. Use HH:MM format" });
    }
    
    const updateData = {
      ...(status && { status: status.toLowerCase() }),
      ...(checkInTime && { checkInTime }),
      ...(checkOutTime && { checkOutTime }),
      ...(notes !== undefined && { notes: notes.trim() }),
      ...(isLate !== undefined && { isLate }),
      ...(lateMinutes !== undefined && { lateMinutes: parseInt(lateMinutes) || 0 }),
      editedAt: new Date(),
      editedBy: 'admin' // Mark as admin edit
    };
    
    // Store original status if it's the first edit
    if (!existingAttendance.originalStatus) {
      updateData.originalStatus = existingAttendance.status;
    }
    
    const updatedAttendance = await Attendance.findByIdAndUpdate(
      id, 
      updateData, 
      { new: true, runValidators: true }
    ).populate('userId', 'name email');
    
    console.log(`Admin updated attendance record: ${id}`);
    
    res.json({ 
      message: "Attendance updated successfully by admin",
      attendance: updatedAttendance
    });
  } catch (error) {
    console.error("Error updating attendance:", error);
    if (error.name === 'CastError') {
      return res.status(400).json({ message: "Invalid attendance record ID format" });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: "Validation error", error: error.message });
    }
    res.status(500).json({ 
      message: "Failed to update attendance", 
      error: error.message 
    });
  }
});

// Delete attendance record (admin only)
router.delete("/attendance/:id", async (req, res) => {
  try {
    const { id } = req.params;
    
    if (!id || id === 'undefined') {
      return res.status(400).json({ message: "Valid attendance record ID is required" });
    }
    
    const attendance = await Attendance.findById(id);
    if (!attendance) {
      return res.status(404).json({ message: "Attendance record not found" });
    }
    
    await Attendance.findByIdAndDelete(id);
    console.log(`Admin deleted attendance record: ${id}`);
    
    res.json({ message: "Attendance record deleted successfully by admin" });
  } catch (error) {
    console.error("Error deleting attendance record:", error);
    if (error.name === 'CastError') {
      return res.status(400).json({ message: "Invalid attendance record ID format" });
    }
    res.status(500).json({ 
      message: "Failed to delete attendance record", 
      error: error.message 
    });
  }
});

// Get system overview statistics
router.get("/overview", async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const totalAttendanceRecords = await Attendance.countDocuments();
    
    // Get current month stats
    const currentDate = new Date();
    const currentMonth = currentDate.getMonth() + 1;
    const currentYear = currentDate.getFullYear();
    
    const startDate = `${currentYear}-${String(currentMonth).padStart(2, '0')}-01`;
    const endDate = `${currentYear}-${String(currentMonth).padStart(2, '0')}-31`;
    
    const currentMonthRecords = await Attendance.countDocuments({
      date: { $gte: startDate, $lte: endDate }
    });
    
    // Get department stats
    const departmentStats = await User.aggregate([
      { $group: { _id: '$department', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);
    
    // Get role stats
    const roleStats = await User.aggregate([
      { $group: { _id: '$role', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]);
    
    const overview = {
      totalUsers,
      totalAttendanceRecords,
      currentMonth: {
        month: currentMonth,
        year: currentYear,
        records: currentMonthRecords
      },
      departmentStats,
      roleStats,
      lastUpdated: new Date()
    };
    
    console.log('Admin fetched system overview');
    res.json(overview);
  } catch (error) {
    console.error("Error fetching system overview:", error);
    res.status(500).json({ message: "Failed to fetch system overview", error: error.message });
  }
});

// Bulk operations for attendance
router.post("/attendance/bulk", async (req, res) => {
  try {
    const { operations } = req.body;
    
    if (!operations || !Array.isArray(operations) || operations.length === 0) {
      return res.status(400).json({ message: "Operations array is required" });
    }
    
    if (operations.length > 100) {
      return res.status(400).json({ message: "Maximum 100 operations allowed per request" });
    }
    
    const results = [];
    
    for (const operation of operations) {
      try {
        const { action, recordId, data } = operation;
        
        if (action === 'update' && recordId && data) {
          const updatedRecord = await Attendance.findByIdAndUpdate(
            recordId,
            { ...data, editedAt: new Date(), editedBy: 'admin' },
            { new: true, runValidators: true }
          ).populate('userId', 'name email');
          
          if (updatedRecord) {
            results.push({ success: true, recordId, action, data: updatedRecord });
          } else {
            results.push({ success: false, recordId, action, error: "Record not found" });
          }
        } else if (action === 'delete' && recordId) {
          const deletedRecord = await Attendance.findByIdAndDelete(recordId);
          if (deletedRecord) {
            results.push({ success: true, recordId, action });
          } else {
            results.push({ success: false, recordId, action, error: "Record not found" });
          }
        } else {
          results.push({ success: false, recordId, action, error: "Invalid operation" });
        }
      } catch (opError) {
        results.push({ 
          success: false, 
          recordId: operation.recordId, 
          action: operation.action, 
          error: opError.message 
        });
      }
    }
    
    const successCount = results.filter(r => r.success).length;
    const failureCount = results.length - successCount;
    
    console.log(`Admin bulk operation: ${successCount} successful, ${failureCount} failed`);
    
    res.json({
      message: `Bulk operation completed: ${successCount} successful, ${failureCount} failed`,
      results,
      summary: { total: results.length, successful: successCount, failed: failureCount }
    });
  } catch (error) {
    console.error("Error in bulk attendance operation:", error);
    res.status(500).json({ message: "Failed to process bulk operations", error: error.message });
  }
});

module.exports = router;