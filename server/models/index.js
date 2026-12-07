const sequelize = require('../config/db');
const logger = require('../utils/logger');
const Application = require('./Application');
const Department = require('./Department');
const Board = require('./Board');
const Member = require('./Member');
const Session = require('./Session');
const Attendance = require('./Attendance');
const Event = require('./Event');
const EventFeedback = require('./EventFeedback');
const Feedback = require('./Feedback');
const User = require('./User');
const PasswordToken = require('./PasswordToken');
const Leaderboard = require('./Leaderboard');
const Sponsor = require('./Sponsor');
const Suggestion = require('./Suggestion');
const Announcement = require('./Announcement');

// Competition-related models
const Competition = require('./Competition');
const CompetitionTask = require('./CompetitionTask');
const CompetitionAnnouncement = require('./CompetitionAnnouncement');
const CompetitionTimeslot = require('./CompetitionTimeslot');
const Team = require('./Team');
const TeamMember = require('./TeamMember');
const TeamInvitation = require('./TeamInvitation');
const Submission = require('./Submission');
const Evaluation = require('./Evaluation');
const JudgeScore = require('./JudgeScore');
const Quiz = require('./Quiz');
const QuizQuestion = require('./QuizQuestion');
const QuizOption = require('./QuizOption');
const QuizAttempt = require('./QuizAttempt');
const QuizAnswer = require('./QuizAnswer');
const AdminNotification = require('./AdminNotification');
const SiteContent = require('./SiteContent');
const Season = require('./Season');
const EmailTemplate = require('./EmailTemplate');
const Course = require('./Course');
const CourseLesson = require('./CourseLesson');
const CourseLessonMaterial = require('./CourseLessonMaterial');
const CourseEnrollment = require('./CourseEnrollment');
const CourseLessonProgress = require('./CourseLessonProgress');
const CourseAnnouncement = require('./CourseAnnouncement');
const CourseLessonAttendance = require('./CourseLessonAttendance');
const Blacklist = require('./Blacklist');
const CyberRunnerScore = require('./CyberRunnerScore');
const DirectEmail = require('./DirectEmail');

// Initialize models
const models = {
  Application,
  Blacklist,
  Department,
  Board,
  Member,
  Session,
  Attendance,
  Event,
  EventFeedback,
  Feedback,
  User,
  PasswordToken,
  Leaderboard,
  Sponsor,
  Suggestion,
  Announcement,
  Competition,
  CompetitionTask,
  CompetitionAnnouncement,
  CompetitionTimeslot,
  Team,
  TeamMember,
  TeamInvitation,
  Submission,
  Evaluation,
  JudgeScore,
  Quiz,
  QuizQuestion,
  QuizOption,
  QuizAttempt,
  QuizAnswer,
  AdminNotification,
  SiteContent,
  Season,
  EmailTemplate,
  Course,
  CourseLesson,
  CourseLessonMaterial,
  CourseEnrollment,
  CourseLessonProgress,
  CourseAnnouncement,
  CourseLessonAttendance,
  CyberRunnerScore,
  DirectEmail
};

// Set up associations

// Application associations
Application.belongsTo(Department, {
  foreignKey: 'first_choice',
  as: 'firstChoiceDepartment'
});
Application.belongsTo(Department, {
  foreignKey: 'second_choice',
  as: 'secondChoiceDepartment',
  allowNull: true
});
Department.hasMany(Application, {
  foreignKey: 'first_choice',
  as: 'firstChoiceApplications'
});
Department.hasMany(Application, {
  foreignKey: 'second_choice',
  as: 'secondChoiceApplications'
});

// Board associations
Board.belongsTo(Department, {
  foreignKey: 'department_id',
  as: 'department',
  allowNull: true
});
Department.hasMany(Board, {
  foreignKey: 'department_id',
  as: 'boardMembers'
});

// Member associations
Member.belongsTo(Department, {
  foreignKey: 'department_id',
  as: 'department'
});
Department.hasMany(Member, {
  foreignKey: 'department_id',
  as: 'members'
});

// Attendance associations
Attendance.belongsTo(Event, {
  foreignKey: 'event_id',
  as: 'event'
});
Event.hasMany(Attendance, {
  foreignKey: 'event_id',
  as: 'attendanceRequests'
});

// EventFeedback associations
EventFeedback.belongsTo(Event, {
  foreignKey: 'event_id',
  as: 'event',
  onDelete: 'CASCADE'
});
Event.hasMany(EventFeedback, {
  foreignKey: 'event_id',
  as: 'feedbacks'
});

// Activity Feedback associations
Feedback.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
  constraints: false
});
User.hasMany(Feedback, {
  foreignKey: 'user_id',
  as: 'feedbacks',
  constraints: false
});
Feedback.belongsTo(Event, {
  foreignKey: 'target_id',
  as: 'event',
  constraints: false
});
Feedback.belongsTo(Course, {
  foreignKey: 'target_id',
  as: 'course',
  constraints: false
});
Feedback.belongsTo(CourseLesson, {
  foreignKey: 'target_id',
  as: 'lesson',
  constraints: false
});
Feedback.belongsTo(Competition, {
  foreignKey: 'target_id',
  as: 'competition',
  constraints: false
});
Feedback.belongsTo(Course, {
  foreignKey: 'course_id',
  as: 'lessonCourse',
  constraints: false
});

// User associations
User.belongsTo(Department, {
  foreignKey: 'department_id',
  as: 'department',
  allowNull: true
});
Department.hasMany(User, {
  foreignKey: 'department_id',
  as: 'users'
});
User.hasMany(Member, {
  foreignKey: 'user_id',
  as: 'member'
});
User.hasMany(Board, {
  foreignKey: 'user_id',
  as: 'boardMember'
});
User.hasMany(PasswordToken, {
  foreignKey: 'user_id',
  as: 'passwordTokens'
});
User.hasMany(Announcement, {
  foreignKey: 'created_by',
  as: 'announcements'
});

Member.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});
Board.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});
PasswordToken.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});
Announcement.belongsTo(User, {
  foreignKey: 'created_by',
  as: 'creator'
});
Announcement.belongsTo(User, {
  foreignKey: 'approved_by',
  as: 'approver'
});

// Leaderboard associations
Leaderboard.belongsTo(Member, {
  foreignKey: 'member_id',
  as: 'member'
});
Member.hasOne(Leaderboard, {
  foreignKey: 'member_id',
  as: 'leaderboard'
});

// Suggestion associations
Suggestion.belongsTo(Member, {
  foreignKey: 'member_id',
  as: 'member'
});
Member.hasMany(Suggestion, {
  foreignKey: 'member_id',
  as: 'suggestions'
});

// ===== COMPETITION ASSOCIATIONS =====

// Competition associations
Competition.belongsTo(User, {
  foreignKey: 'created_by',
  as: 'creator'
});
User.hasMany(Competition, {
  foreignKey: 'created_by',
  as: 'competitions'
});

// Team associations
Team.belongsTo(Competition, {
  foreignKey: 'competition_id',
  as: 'competition',
  onDelete: 'CASCADE'
});
Competition.hasMany(Team, {
  foreignKey: 'competition_id',
  as: 'teams'
});

// CompetitionTimeslot associations
CompetitionTimeslot.belongsTo(Competition, {
  foreignKey: 'competition_id',
  as: 'competition',
  onDelete: 'CASCADE'
});
Competition.hasMany(CompetitionTimeslot, {
  foreignKey: 'competition_id',
  as: 'timeslots'
});

CompetitionTimeslot.belongsTo(Team, {
  foreignKey: 'assigned_team_id',
  as: 'assignedTeam',
  onDelete: 'SET NULL'
});
Team.hasMany(CompetitionTimeslot, {
  foreignKey: 'assigned_team_id',
  as: 'assignedTimeslots'
});

CompetitionTimeslot.belongsTo(User, {
  foreignKey: 'assigned_by_admin_user_id',
  as: 'assignedByAdmin',
  onDelete: 'SET NULL'
});
User.hasMany(CompetitionTimeslot, {
  foreignKey: 'assigned_by_admin_user_id',
  as: 'adminAssignedTimeslots'
});

Competition.hasMany(CompetitionTask, {
  foreignKey: 'competition_id',
  as: 'tasks',
  onDelete: 'CASCADE'
});
CompetitionTask.belongsTo(Competition, {
  foreignKey: 'competition_id',
  as: 'competition',
  onDelete: 'CASCADE'
});

// CompetitionAnnouncement associations
Competition.hasMany(CompetitionAnnouncement, {
  foreignKey: 'competition_id',
  as: 'announcements',
  onDelete: 'CASCADE'
});
CompetitionAnnouncement.belongsTo(Competition, {
  foreignKey: 'competition_id',
  as: 'competition',
  onDelete: 'CASCADE'
});

CompetitionAnnouncement.belongsTo(User, {
  foreignKey: 'created_by',
  as: 'creator'
});
CompetitionAnnouncement.belongsTo(User, {
  foreignKey: 'approved_by',
  as: 'approver'
});
User.hasMany(CompetitionAnnouncement, {
  foreignKey: 'created_by',
  as: 'competitionAnnouncements'
});

Team.belongsTo(User, {
  foreignKey: 'created_by_user_id',
  as: 'creator'
});
User.hasMany(Team, {
  foreignKey: 'created_by_user_id',
  as: 'createdTeams'
});

// TeamMember associations
TeamMember.belongsTo(Team, {
  foreignKey: 'team_id',
  as: 'team',
  onDelete: 'CASCADE'
});
Team.hasMany(TeamMember, {
  foreignKey: 'team_id',
  as: 'members'
});

TeamMember.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
  onDelete: 'CASCADE'
});
User.hasMany(TeamMember, {
  foreignKey: 'user_id',
  as: 'teamMemberships'
});

// TeamInvitation associations
TeamInvitation.belongsTo(Team, {
  foreignKey: 'team_id',
  as: 'team',
  onDelete: 'CASCADE'
});
Team.hasMany(TeamInvitation, {
  foreignKey: 'team_id',
  as: 'invitations'
});

TeamInvitation.belongsTo(User, {
  foreignKey: 'invited_user_id',
  as: 'invitedUser',
  onDelete: 'SET NULL'
});
User.hasMany(TeamInvitation, {
  foreignKey: 'invited_user_id',
  as: 'receivedInvitations'
});

// Submission associations
Submission.belongsTo(Competition, {
  foreignKey: 'competition_id',
  as: 'competition',
  onDelete: 'CASCADE'
});
Competition.hasMany(Submission, {
  foreignKey: 'competition_id',
  as: 'submissions'
});

Submission.belongsTo(Team, {
  foreignKey: 'team_id',
  as: 'team',
  onDelete: 'CASCADE'
});
Team.hasMany(Submission, {
  foreignKey: 'team_id',
  as: 'submissions'
});

Submission.hasOne(Evaluation, {
  foreignKey: 'submission_id',
  as: 'evaluation',
  onDelete: 'CASCADE'
});
Evaluation.belongsTo(Submission, {
  foreignKey: 'submission_id',
  as: 'submission',
  onDelete: 'CASCADE'
});

Submission.hasMany(JudgeScore, {
  foreignKey: 'submission_id',
  as: 'judgeScores',
  onDelete: 'CASCADE'
});
JudgeScore.belongsTo(Submission, {
  foreignKey: 'submission_id',
  as: 'submission',
  onDelete: 'CASCADE'
});
JudgeScore.belongsTo(User, {
  foreignKey: 'judge_id',
  as: 'judge',
  onDelete: 'CASCADE'
});
User.hasMany(JudgeScore, {
  foreignKey: 'judge_id',
  as: 'submissionJudgeScores'
});

// Quiz associations
Quiz.belongsTo(Competition, {
  foreignKey: 'competition_id',
  as: 'competition',
  onDelete: 'CASCADE'
});
Competition.hasMany(Quiz, {
  foreignKey: 'competition_id',
  as: 'quizzes'
});

Quiz.belongsTo(User, {
  foreignKey: 'created_by',
  as: 'creator'
});
User.hasMany(Quiz, {
  foreignKey: 'created_by',
  as: 'createdQuizzes'
});

// QuizQuestion associations
QuizQuestion.belongsTo(Quiz, {
  foreignKey: 'quiz_id',
  as: 'quiz',
  onDelete: 'CASCADE'
});
Quiz.hasMany(QuizQuestion, {
  foreignKey: 'quiz_id',
  as: 'questions'
});

// QuizOption associations
QuizOption.belongsTo(QuizQuestion, {
  foreignKey: 'question_id',
  as: 'question',
  onDelete: 'CASCADE'
});
QuizQuestion.hasMany(QuizOption, {
  foreignKey: 'question_id',
  as: 'options'
});

// QuizAttempt associations
QuizAttempt.belongsTo(Quiz, {
  foreignKey: 'quiz_id',
  as: 'quiz',
  onDelete: 'CASCADE'
});
Quiz.hasMany(QuizAttempt, {
  foreignKey: 'quiz_id',
  as: 'attempts'
});

QuizAttempt.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user',
  onDelete: 'CASCADE'
});
User.hasMany(QuizAttempt, {
  foreignKey: 'user_id',
  as: 'quizAttempts'
});

// QuizAnswer associations
QuizAnswer.belongsTo(QuizAttempt, {
  foreignKey: 'attempt_id',
  as: 'attempt',
  onDelete: 'CASCADE'
});
QuizAttempt.hasMany(QuizAnswer, {
  foreignKey: 'attempt_id',
  as: 'answers'
});

QuizAnswer.belongsTo(QuizQuestion, {
  foreignKey: 'question_id',
  as: 'question',
  onDelete: 'CASCADE'
});
QuizQuestion.hasMany(QuizAnswer, {
  foreignKey: 'question_id',
  as: 'answers'
});

QuizAnswer.belongsTo(QuizOption, {
  foreignKey: 'selected_option_id',
  as: 'selectedOption',
  onDelete: 'SET NULL'
});
QuizOption.hasMany(QuizAnswer, {
  foreignKey: 'selected_option_id',
  as: 'answers'
});

// AdminNotification associations
AdminNotification.belongsTo(User, {
  foreignKey: 'performed_by',
  as: 'performer'
});
User.hasMany(AdminNotification, {
  foreignKey: 'performed_by',
  as: 'adminNotifications'
});

// Course associations
Course.hasMany(CourseLesson, {
  foreignKey: 'course_id',
  as: 'lessons',
  onDelete: 'CASCADE'
});
CourseLesson.belongsTo(Course, {
  foreignKey: 'course_id',
  as: 'course'
});

CourseLesson.hasMany(CourseLessonMaterial, {
  foreignKey: 'lesson_id',
  as: 'materials',
  onDelete: 'CASCADE'
});
CourseLessonMaterial.belongsTo(CourseLesson, {
  foreignKey: 'lesson_id',
  as: 'lesson'
});

Course.hasMany(CourseEnrollment, {
  foreignKey: 'course_id',
  as: 'enrollments',
  onDelete: 'CASCADE'
});
CourseEnrollment.belongsTo(Course, {
  foreignKey: 'course_id',
  as: 'course'
});

CourseEnrollment.hasMany(CourseLessonProgress, {
  foreignKey: 'enrollment_id',
  as: 'lessonProgress',
  onDelete: 'CASCADE'
});
CourseLessonProgress.belongsTo(CourseEnrollment, {
  foreignKey: 'enrollment_id',
  as: 'enrollment'
});

CourseLesson.hasMany(CourseLessonProgress, {
  foreignKey: 'lesson_id',
  as: 'progressEntries',
  onDelete: 'CASCADE'
});
CourseLessonProgress.belongsTo(CourseLesson, {
  foreignKey: 'lesson_id',
  as: 'lesson'
});

// CourseAnnouncement associations
Course.hasMany(CourseAnnouncement, {
  foreignKey: 'course_id',
  as: 'announcements',
  onDelete: 'CASCADE'
});
CourseAnnouncement.belongsTo(Course, {
  foreignKey: 'course_id',
  as: 'course',
  onDelete: 'CASCADE'
});

User.hasMany(CourseAnnouncement, {
  foreignKey: 'created_by',
  as: 'courseAnnouncements'
});
CourseAnnouncement.belongsTo(User, {
  foreignKey: 'created_by',
  as: 'creator'
});
CourseAnnouncement.belongsTo(User, {
  foreignKey: 'approved_by',
  as: 'approver'
});

CourseEnrollment.hasMany(CourseAnnouncement, {
  foreignKey: 'target_enrollment_id',
  as: 'announcements',
  onDelete: 'SET NULL'
});
CourseAnnouncement.belongsTo(CourseEnrollment, {
  foreignKey: 'target_enrollment_id',
  as: 'targetEnrollment',
  onDelete: 'SET NULL'
});

// CourseLessonAttendance associations
Course.hasMany(CourseLessonAttendance, {
  foreignKey: 'course_id',
  as: 'lessonAttendances',
  onDelete: 'CASCADE'
});
CourseLessonAttendance.belongsTo(Course, {
  foreignKey: 'course_id',
  as: 'course'
});

CourseLesson.hasMany(CourseLessonAttendance, {
  foreignKey: 'lesson_id',
  as: 'attendanceRecords',
  onDelete: 'CASCADE'
});
CourseLessonAttendance.belongsTo(CourseLesson, {
  foreignKey: 'lesson_id',
  as: 'lesson'
});

CourseEnrollment.hasMany(CourseLessonAttendance, {
  foreignKey: 'enrollment_id',
  as: 'lessonAttendances',
  onDelete: 'CASCADE'
});
CourseLessonAttendance.belongsTo(CourseEnrollment, {
  foreignKey: 'enrollment_id',
  as: 'enrollment'
});

// Season associations
const seasonScoped = [
  { model: Board, as: 'boardMembers' },
  { model: Event, as: 'events' },
  { model: Sponsor, as: 'sponsors' },
  { model: Competition, as: 'competitions' },
  { model: Announcement, as: 'announcements' },
  { model: Application, as: 'applications' },
  { model: Member, as: 'members' },
  { model: AdminNotification, as: 'adminNotificationsBySeason' },
  { model: User, as: 'users' },
  { model: Course, as: 'courses' }
];

seasonScoped.forEach(({ model, as }) => {
  model.belongsTo(Season, {
    foreignKey: 'season_id',
    as: 'season'
  });
  Season.hasMany(model, {
    foreignKey: 'season_id',
    as
  });
});

// Blacklist associations
Blacklist.belongsTo(User, {
  foreignKey: 'created_by_user_id',
  as: 'creator'
});
User.hasMany(Blacklist, {
  foreignKey: 'created_by_user_id',
  as: 'blacklistEntries'
});

// CyberRunnerScore associations
CyberRunnerScore.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});
User.hasMany(CyberRunnerScore, {
  foreignKey: 'user_id',
  as: 'cyberrunnerScores'
});
// DirectEmail associations
DirectEmail.belongsTo(User, {
  foreignKey: 'sender_id',
  as: 'sender'
});
User.hasMany(DirectEmail, {
  foreignKey: 'sender_id',
  as: 'sentDirectEmails'
});


// Sync models with database.
// Prefer targeted patch scripts (patchCmsSchema / patchSeasonSchema) over alter:true.
// MySQL InnoDB allows max 64 indexes per table; repeated alter sync piles up FKs/indexes
// and can fail with ER_TOO_MANY_KEYS (seen on users after season_id).
// Opt in only when needed: DB_SYNC_ALTER=true
async function ensureAnnouncementColumns() {
  const columns = [
    ['send_email', 'send_email TINYINT(1) NOT NULL DEFAULT 0'],
    ['publish_to_website', 'publish_to_website TINYINT(1) NOT NULL DEFAULT 1'],
    ['cta_label', 'cta_label VARCHAR(80) NULL'],
    ['cta_url', 'cta_url VARCHAR(512) NULL'],
    ['approval_status', "approval_status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'approved'"],
    ['approved_by', 'approved_by INT NULL'],
    ['rejection_reason', 'rejection_reason TEXT NULL'],
    ['email_sent', 'email_sent TINYINT(1) NOT NULL DEFAULT 0']
  ];
  for (const [name, ddl] of columns) {
    try {
      const [rows] = await sequelize.query(
        `SELECT COUNT(*) AS c
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = 'announcements'
           AND COLUMN_NAME = ?`,
        { replacements: [name] }
      );
      if (Number(rows[0]?.c) > 0) continue;
      await sequelize.query(`ALTER TABLE \`announcements\` ADD COLUMN ${ddl}`);
      logger.info(`Added announcements.${name}`);
    } catch (err) {
      logger.warn(`Could not ensure announcements.${name}:`, { message: err.parent?.sqlMessage || err.message });
    }
  }
}

async function ensureCourseAnnouncementColumns() {
  const columns = [
    ['approval_status', "approval_status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'approved'"],
    ['approved_by', 'approved_by INT NULL'],
    ['rejection_reason', 'rejection_reason TEXT NULL'],
    ['email_sent', 'email_sent TINYINT(1) NOT NULL DEFAULT 0']
  ];
  for (const [name, ddl] of columns) {
    try {
      const [rows] = await sequelize.query(
        `SELECT COUNT(*) AS c
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = 'course_announcements'
           AND COLUMN_NAME = ?`,
        { replacements: [name] }
      );
      if (Number(rows[0]?.c) > 0) continue;
      await sequelize.query(`ALTER TABLE \`course_announcements\` ADD COLUMN ${ddl}`);
      logger.info(`Added course_announcements.${name}`);
    } catch (err) {
      logger.warn(`Could not ensure course_announcements.${name}:`, { message: err.parent?.sqlMessage || err.message });
    }
  }
}

async function ensureCompetitionAnnouncementColumns() {
  const columns = [
    ['approval_status', "approval_status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'approved'"],
    ['approved_by', 'approved_by INT NULL'],
    ['rejection_reason', 'rejection_reason TEXT NULL'],
    ['email_sent', 'email_sent TINYINT(1) NOT NULL DEFAULT 0']
  ];
  for (const [name, ddl] of columns) {
    try {
      const [rows] = await sequelize.query(
        `SELECT COUNT(*) AS c
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = 'competition_announcements'
           AND COLUMN_NAME = ?`,
        { replacements: [name] }
      );
      if (Number(rows[0]?.c) > 0) continue;
      await sequelize.query(`ALTER TABLE \`competition_announcements\` ADD COLUMN ${ddl}`);
      logger.info(`Added competition_announcements.${name}`);
    } catch (err) {
      logger.warn(`Could not ensure competition_announcements.${name}:`, { message: err.parent?.sqlMessage || err.message });
    }
  }
}

async function ensureUserEmailColumns() {
  try {
    const [rows] = await sequelize.query(
      `SELECT COUNT(*) AS c
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'users'
         AND COLUMN_NAME = 'email_unsubscribed_at'`
    );
    if (Number(rows[0]?.c) > 0) return;
    await sequelize.query(
      'ALTER TABLE `users` ADD COLUMN email_unsubscribed_at DATETIME NULL'
    );
    logger.info('Added users.email_unsubscribed_at');
  } catch (err) {
    logger.warn('Could not ensure users.email_unsubscribed_at:', {
      message: err.parent?.sqlMessage || err.message
    });
  }
}

async function ensureCourseAnnouncementTable() {
  try {
    const [rows] = await sequelize.query(
      `SELECT COUNT(*) AS c
       FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'course_announcements'`
    );
    if (Number(rows[0]?.c) > 0) return;
    await CourseAnnouncement.sync();
    logger.info('Created course_announcements table');
  } catch (err) {
    logger.warn('Could not ensure course_announcements table:', {
      message: err.parent?.sqlMessage || err.message
    });
  }
}

async function ensureCourseColumnsAndAttendanceTable() {
  try {
    const [rows] = await sequelize.query(
      `SELECT COUNT(*) AS c
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'courses'
         AND COLUMN_NAME = 'max_attendance'`
    );
    if (Number(rows[0]?.c) === 0) {
      await sequelize.query(
        'ALTER TABLE `courses` ADD COLUMN max_attendance INT NULL DEFAULT NULL'
      );
      logger.info('Added courses.max_attendance column');
    }
  } catch (err) {
    logger.warn('Could not ensure courses.max_attendance:', {
      message: err.parent?.sqlMessage || err.message
    });
  }

  try {
    const [rows] = await sequelize.query(
      `SELECT COUNT(*) AS c
       FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'course_lesson_attendance'`
    );
    if (Number(rows[0]?.c) === 0) {
      await CourseLessonAttendance.sync();
      logger.info('Created course_lesson_attendance table');
    }
  } catch (err) {
    logger.warn('Could not ensure course_lesson_attendance table:', {
      message: err.parent?.sqlMessage || err.message
    });
  }
}

async function ensureBlacklistTable() {
  try {
    const [rows] = await sequelize.query(
      `SELECT COUNT(*) AS c
       FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'blacklists'`
    );
    if (Number(rows[0]?.c) === 0) {
      await Blacklist.sync();
      logger.info('Created blacklists table');
    }
  } catch (err) {
    logger.warn('Could not ensure blacklists table:', {
      message: err.parent?.sqlMessage || err.message
    });
  }
}

async function ensureCyberRunnerTable() {
  try {
    const [rows] = await sequelize.query(
      `SELECT COUNT(*) AS c
       FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'cyberrunner_scores'`
    );
    if (Number(rows[0]?.c) === 0) {
      await CyberRunnerScore.sync();
      logger.info('Created cyberrunner_scores table');
    }
  } catch (err) {
    logger.warn('Could not ensure cyberrunner_scores table:', {
      message: err.parent?.sqlMessage || err.message
    });
  }
}

async function ensureCourseEnrollmentColumns() {
  try {
    const [rows] = await sequelize.query(
      `SELECT COUNT(*) AS c
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'course_enrollments'
         AND COLUMN_NAME = 'attendance_type'`
    );
    if (Number(rows[0]?.c) === 0) {
      await sequelize.query(
        "ALTER TABLE `course_enrollments` ADD COLUMN `attendance_type` ENUM('live_attendance', 'recordings_only') NOT NULL DEFAULT 'live_attendance'"
      );
      logger.info('Added course_enrollments.attendance_type column');
    }
  } catch (err) {
    logger.warn('Could not ensure course_enrollments.attendance_type:', {
      message: err.parent?.sqlMessage || err.message
    });
  }
}

async function ensureApplicationFacultyColumn() {
  try {
    const [rows] = await sequelize.query(
      `SELECT DATA_TYPE
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'applications'
         AND COLUMN_NAME = 'faculty'`
    );
    const dataType = String(rows[0]?.DATA_TYPE || '').toLowerCase();
    if (dataType && dataType !== 'varchar') {
      await sequelize.query(
        'ALTER TABLE `applications` MODIFY COLUMN `faculty` VARCHAR(100) NOT NULL'
      );
      logger.info('Converted applications.faculty column to VARCHAR(100)');
    }
  } catch (err) {
    logger.warn('Could not ensure applications.faculty VARCHAR(100):', {
      message: err.parent?.sqlMessage || err.message
    });
  }
}

async function ensureApplicationMultiSeasonIndexes() {
  try {
    const [idxRows] = await sequelize.query(
      `SELECT INDEX_NAME, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS cols
       FROM INFORMATION_SCHEMA.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'applications'
         AND NON_UNIQUE = 0
         AND INDEX_NAME <> 'PRIMARY'
       GROUP BY INDEX_NAME`
    );
    for (const row of idxRows || []) {
      const cols = String(row.cols || '').toLowerCase();
      if (cols === 'university_id' || cols === 'email') {
        await sequelize.query(`ALTER TABLE \`applications\` DROP INDEX \`${row.INDEX_NAME}\``);
        logger.info(`Dropped legacy unique index ${row.INDEX_NAME} (${cols}) on applications`);
      }
    }

    const hasComposite = (idxRows || []).some(
      (r) => String(r.cols || '').toLowerCase() === 'university_id,season_id'
    );
    if (!hasComposite) {
      await sequelize.query(
        'ALTER TABLE `applications` ADD UNIQUE INDEX `uniq_applications_university_season` (`university_id`, `season_id`)'
      );
      logger.info('Added composite unique index uniq_applications_university_season on applications');
    }
  } catch (err) {
    logger.warn('Could not ensure applications multi-season indexes:', {
      message: err.parent?.sqlMessage || err.message
    });
  }
}

async function ensureDirectEmailTable() {
  try {
    const [rows] = await sequelize.query(
      `SELECT COUNT(*) AS c
       FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'direct_emails'`
    );
    if (Number(rows[0]?.c) === 0) {
      await DirectEmail.sync();
      logger.info('Created direct_emails table');
    }
  } catch (err) {
    logger.warn('Could not ensure direct_emails table:', {
      message: err.parent?.sqlMessage || err.message
    });
  }
}

const syncModels = async () => {
  try {
    const alterRequested = String(process.env.DB_SYNC_ALTER || '').toLowerCase() === 'true';
    const isProduction = String(process.env.NODE_ENV || '').toLowerCase() === 'production';
    const useAlter = alterRequested && !isProduction;
    if (alterRequested && isProduction) {
      logger.warn('Ignoring DB_SYNC_ALTER in production; explicit schema patch scripts are required for database changes');
    }

    if (useAlter) {
      await sequelize.sync({ alter: true });
      logger.info('Models synchronized with database successfully (alter: true)');
    } else {
      await sequelize.sync();
      logger.info('Models synchronized with database successfully');
    }
    await ensureAnnouncementColumns();
    await ensureCourseAnnouncementColumns();
    await ensureCompetitionAnnouncementColumns();
    await ensureUserEmailColumns();
    await ensureCourseAnnouncementTable();
    await ensureCourseColumnsAndAttendanceTable();
    await ensureCourseEnrollmentColumns();
    await ensureBlacklistTable();
    await ensureCyberRunnerTable();
    await ensureDirectEmailTable();
    await ensureApplicationFacultyColumn();
    await ensureApplicationMultiSeasonIndexes();
  } catch (error) {
    logger.error('Error synchronizing models:', error);
    logger.info('Note: If you have existing data, you may need to manually adjust the schema');
  }
};

module.exports = {
  ...models,
  sequelize,
  syncModels
};
