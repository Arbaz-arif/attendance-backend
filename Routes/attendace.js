const express = require("express");
const Attendance = require("../Models/Attendace");
const router = express.Router();
const User = require("../Models/User");

// Mark attendance with time tracking
router.post("/", async (req, res) => {
  try {
    const { userId, status, date, checkInTime, checkOutTime, notes } = req.body;
    
    // Validate required fields
    if (!userId || !status || !date) {
      return res.status(400).json({ 
        message: "Missing required fields: userId, status, and date are required" 
      });
    }

    // Validate status
    const validStatuses = ['present', 'absent', 'leave', 'late'];
    if (!validStatuses.includes(status.toLowerCase())) {
      return res.status(400).json({ 
        message: "Invalid status. Must be one of: present, absent, leave, late" 
      });
    }

    // Check if attendance already exists for this user and date
    const existingAttendance = await Attendance.findOne({ 
      userId, 
      date: new Date(date).toISOString().split('T')[0] 
    });

    if (existingAttendance) {
      return res.status(409).json({ 
        message: "Attendance already marked for this date",
        existingStatus: existingAttendance.status,
        canEdit: true
      });
    }

    // Calculate if late (if check-in time is provided)
    let isLate = false;
    let lateMinutes = 0;
    
    if (checkInTime && status === 'present') {
      const [hours, minutes] = checkInTime.split(':').map(Number);
      const checkInMinutes = hours * 60 + minutes;
      const standardTime = 9 * 60; // 9:00 AM in minutes
      
      if (checkInMinutes > standardTime) {
        isLate = true;
        lateMinutes = checkInMinutes - standardTime;
      }
    }

    // Create new attendance record
    const attendance = new Attendance({ 
      userId, 
      status: status.toLowerCase(),
      date: new Date(date).toISOString().split('T')[0],
      checkInTime: checkInTime || null,
      checkOutTime: checkOutTime || null,
      isLate,
      lateMinutes,
      notes: notes || "",
      originalStatus: status.toLowerCase()
    });
    
    await attendance.save();

    console.log(`Attendance marked: User ${userId} - ${status} on ${date}${isLate ? ` (${lateMinutes} minutes late)` : ''}`);

    res.status(201).json({ 
      message: "Attendance marked successfully",
      attendance: {
        id: attendance._id,
        userId: attendance.userId,
        status: attendance.status,
        date: attendance.date,
        checkInTime: attendance.checkInTime,
        checkOutTime: attendance.checkOutTime,
        isLate: attendance.isLate,
        lateMinutes: attendance.lateMinutes,
        notes: attendance.notes
      }
    });
  } catch (error) {
    console.error("Error marking attendance:", error);
    res.status(500).json({ 
      message: "Failed to mark attendance",
      error: error.message 
    });
  }
});

// Edit existing attendance
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { status, checkInTime, checkOutTime, notes } = req.body;
    const { id: userId } = req.user || {}; // From auth middleware

    // Find existing attendance
    const existingAttendance = await Attendance.findById(id);
    if (!existingAttendance) {
      return res.status(404).json({ message: "Attendance record not found" });
    }

    // Check if user can edit this record (own record or admin)
    if (existingAttendance.userId.toString() !== userId && req.user?.role !== 'admin') {
      return res.status(403).json({ message: "You can only edit your own attendance records" });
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

    // Calculate if late (if check-in time is provided)
    let isLate = false;
    let lateMinutes = 0;
    
    if (checkInTime && (status === 'present' || existingAttendance.status === 'present')) {
      const [hours, minutes] = checkInTime.split(':').map(Number);
      const checkInMinutes = hours * 60 + minutes;
      const standardTime = 9 * 60; // 9:00 AM in minutes
      
      if (checkInMinutes > standardTime) {
        isLate = true;
        lateMinutes = checkInMinutes - standardTime;
      }
    }

    // Update attendance record
    const updateData = {
      ...(status && { status: status.toLowerCase() }),
      ...(checkInTime && { checkInTime }),
      ...(checkOutTime && { checkOutTime }),
      ...(notes !== undefined && { notes }),
      isLate,
      lateMinutes,
      editedAt: new Date(),
      editedBy: userId
    };

    // Store original status if it's the first edit
    if (!existingAttendance.originalStatus) {
      updateData.originalStatus = existingAttendance.status;
    }

    const updatedAttendance = await Attendance.findByIdAndUpdate(
      id, 
      updateData, 
      { new: true, runValidators: true }
    );

    console.log(`Attendance updated: Record ${id} by user ${userId}`);

    res.json({ 
      message: "Attendance updated successfully",
      attendance: updatedAttendance
    });
  } catch (error) {
    console.error("Error updating attendance:", error);
    res.status(500).json({ 
      message: "Failed to update attendance",
      error: error.message 
    });
  }
});

// Get user attendance records
router.get("/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    
    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }

    const attendance = await Attendance.find({ userId }).sort({ date: -1 });
    res.json(attendance);
  } catch (error) {
    console.error("Error fetching user attendance:", error);
    res.status(500).json({ 
      message: "Failed to fetch attendance records",
      error: error.message 
    });
  }
});

// Get attendance summary with enhanced stats
router.get("/summary/:userId", async (req, res) => {
  const { userId } = req.params;
  const { year, month } = req.query;

  try {
    if (!year || !month) {
      return res.status(400).json({ message: "Year and Month are required" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const startDate = new Date(`${year}-${month}-01`)
      .toISOString()
      .slice(0, 10);
    const endDate = new Date(`${year}-${month}-31`).toISOString().slice(0, 10);

    console.log(`Fetching attendance summary for user ${userId} from ${startDate} to ${endDate}`);

    const attendanceRecords = await Attendance.find({
      userId,
      date: { $gte: startDate, $lte: endDate },
    });

    console.log(`Found ${attendanceRecords.length} attendance records`);

    const presentDays = attendanceRecords.filter(
      (record) => record.status === "present"
    ).length;
    const absentDays = attendanceRecords.filter(
      (record) => record.status === "absent"
    ).length;
    const leaveDays = attendanceRecords.filter(
      (record) => record.status === "leave"
    ).length;
    const lateDays = attendanceRecords.filter(
      (record) => record.status === "late"
    ).length;
    const onTimeDays = attendanceRecords.filter(
      (record) => record.status === "present" && !record.isLate
    ).length;

    const totalLateMinutes = attendanceRecords
      .filter(record => record.isLate)
      .reduce((total, record) => total + (record.lateMinutes || 0), 0);

    const summary = {
      userName: user.name,
      userEmail: user.email,
      year: parseInt(year),
      month: parseInt(month),
      presentDays,
      absentDays,
      leaveDays,
      lateDays,
      onTimeDays,
      totalDays: presentDays + absentDays + leaveDays + lateDays,
      totalLateMinutes,
      averageLateMinutes: lateDays > 0 ? Math.round(totalLateMinutes / lateDays) : 0,
      attendanceRate: presentDays + absentDays + leaveDays + lateDays > 0 
        ? Math.round(((presentDays + lateDays) / (presentDays + absentDays + leaveDays + lateDays)) * 100) 
        : 0
    };

    console.log(`Attendance summary for ${user.name}:`, summary);

    res.json(summary);
  } catch (err) {
    console.error("Server Error:", err);
    res.status(500).json({ message: "Server Error", error: err.message });
  }
});

// Get detailed attendance records
router.get("/details/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const { year, month } = req.query;

    if (!userId || !year || !month) {
      return res
        .status(400)
        .json({ error: "Missing required query parameters" });
    }

    const yearInt = parseInt(year, 10);
    const monthInt = parseInt(month, 10);

    if (isNaN(yearInt) || isNaN(monthInt) || monthInt < 1 || monthInt > 12) {
      return res.status(400).json({ error: "Invalid year or month format" });
    }

    const startDate = `${yearInt}-${String(monthInt).padStart(2, "0")}-01`;
    const endDate = `${yearInt}-${String(monthInt + 1).padStart(2, "0")}-01`;

    console.log(`Querying MongoDB from: ${startDate} to ${endDate}`);

    const records = await Attendance.find({
      userId,
      date: { $gte: startDate, $lt: endDate },
    }).sort({ date: 1 });

    console.log(`Fetched ${records.length} attendance records`);

    res.json(records);
  } catch (error) {
    console.error("Server Error Fetching Attendance:", error);
    res.status(500).json({ error: "Failed to fetch attendance records" });
  }
});

// Delete attendance record (admin only or own record)
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { id: userId } = req.user || {};

    const attendance = await Attendance.findById(id);
    if (!attendance) {
      return res.status(404).json({ message: "Attendance record not found" });
    }

    // Check permissions
    if (attendance.userId.toString() !== userId && req.user?.role !== 'admin') {
      return res.status(403).json({ message: "You can only delete your own attendance records" });
    }

    await Attendance.findByIdAndDelete(id);
    console.log(`Attendance deleted: Record ${id} by user ${userId}`);

    res.json({ message: "Attendance record deleted successfully" });
  } catch (error) {
    console.error("Error deleting attendance:", error);
    res.status(500).json({ 
      message: "Failed to delete attendance record",
      error: error.message 
    });
  }
});

module.exports = router;