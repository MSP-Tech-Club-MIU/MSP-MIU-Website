const { QueryTypes, Op } = require('sequelize');
const { Competition, Event, Attendance, Application, Member, Board, User, Department, Suggestion, EventFeedback, Feedback, Course, CourseLesson, Team, sequelize } = require('../models');
const { ensureQuizForCompetition } = require('../utils/ensureQuizForCompetition');
const AdminNotification = require('../models/AdminNotification');
const { parsePagination, paginationMeta } = require('../utils/pagination');
const {
    resolveSeasonFilter,
    seasonInclude,
    resolveSeasonIdForWrite,
    getDefaultSeasonId
} = require('../utils/seasonFilter');
const { logAdminAction } = require('../utils/adminNotification');
const { loadCurrentSeasonBoardMember } = require('../middlewares/adminAuth');
const { isAdminEligibleBoardMember } = require('../utils/adminEligibleBoard');
const { isProgramsEligibleBoardMember } = require('../utils/programsEligibleBoard');
const { hasColumn } = require('../utils/schemaInspector');
const logger = require('../utils/logger');

/**
 * Check current authenticated user's admin access capabilities (returns HTTP 200).
 * Avoids probing /api/admin/dashboard (which logs 403 for non-full-admin users).
 */
const getAdminAccess = async (req, res) => {
    try {
        if (!req.user || !req.user.user_id) {
            return res.status(401).json({
                success: false,
                error: 'Authentication Required'
            });
        }

        const userId = req.user.user_id;
        const [{ boardMember }, user] = await Promise.all([
            loadCurrentSeasonBoardMember(userId),
            User.findByPk(userId, {
                attributes: ['user_id', 'role', 'department_id', 'full_name', 'email']
            }).catch(() => null)
        ]);

        const isFullAdmin = Boolean(boardMember && isAdminEligibleBoardMember(boardMember));
        const role = user?.role || req.user.role;
        const deptRaw = user?.department_id ?? req.user.department;
        const deptId = typeof deptRaw === 'number' ? deptRaw : parseInt(deptRaw, 10);

        const isProgramsAdmin = Boolean(
            !isFullAdmin &&
            boardMember &&
            (role === 'board' || role === 'admin') &&
            isProgramsEligibleBoardMember(boardMember)
        );

        const isRegistrationsAdmin = Boolean(
            !isFullAdmin &&
            !isProgramsAdmin &&
            (role === 'board' || role === 'admin' || (!Number.isNaN(deptId) && deptId === 5))
        );

        let accessLevel = null;
        if (isFullAdmin) {
            accessLevel = 'full';
        } else if (isProgramsAdmin) {
            accessLevel = 'programs';
        } else if (isRegistrationsAdmin) {
            accessLevel = 'registrations';
        }

        const homePath =
            accessLevel === 'full'
                ? '/admin/dashboard'
                : accessLevel === 'programs'
                  ? '/admin/events'
                  : accessLevel === 'registrations'
                    ? '/admin/registrations'
                    : null;

        let adminInfo = null;
        if (boardMember) {
            let adminTitle = boardMember.position;
            if (boardMember.position === 'Head' && Number(boardMember.department_id) === 1) {
                adminTitle = 'Head of Software Development';
            }
            adminInfo = {
                full_name: boardMember.full_name,
                position: boardMember.position,
                title: adminTitle,
                department_id: boardMember.department_id
            };
        }

        return res.json({
            success: true,
            data: {
                hasFullAdmin: isFullAdmin,
                hasAnyAdminAccess: Boolean(accessLevel),
                accessLevel,
                homePath,
                boardMember: boardMember || null,
                adminInfo
            }
        });
    } catch (error) {
        logger.error('Error checking admin access:', error);
        return res.status(500).json({
            success: false,
            error: 'Failed to check admin access'
        });
    }
};

function parseCompetitionConfig(configValue) {
    if (!configValue) return null;
    if (typeof configValue === 'object') return configValue;
    try {
        return JSON.parse(configValue);
    } catch (_) {
        return null;
    }
}

function writeCompetitionConfig(configObj) {
    if (configObj == null) return null;
    return JSON.stringify(configObj);
}

/**
 * Get dashboard statistics + current admin info
 */
const getDashboardStats = async (req, res) => {
    try {
        const seasonFilter = await resolveSeasonFilter(req.query);
        const seasonWhere = seasonFilter.where;

        const [
            totalMembers,
            totalCompetitions,
            totalEvents,
            pendingAttendance,
            totalApplications,
            pendingApplications
        ] = await Promise.all([
            Member.count({ where: seasonWhere }),
            Competition.count({ where: seasonWhere }),
            Event.count({ where: seasonWhere }),
            Attendance.count({
                where: { attended: false },
                include: [
                    {
                        model: Event,
                        as: 'event',
                        required: true,
                        attributes: [],
                        ...(seasonWhere.season_id != null
                            ? { where: { season_id: seasonWhere.season_id } }
                            : {})
                    }
                ],
                distinct: true
            }),
            Application.count({ where: seasonWhere }),
            Application.count({ where: { ...seasonWhere, status: 'pending' } })
        ]);

        // Get the logged-in admin's board info
        const boardMember = req.boardMember;
        let adminInfo = null;
        if (boardMember) {
            // Determine admin title
            let adminTitle = boardMember.position;
            if (boardMember.position === 'Head' && boardMember.department_id === 1) {
                adminTitle = 'Head of Software Development';
            }
            adminInfo = {
                full_name: boardMember.full_name,
                position: boardMember.position,
                title: adminTitle,
                department_id: boardMember.department_id
            };
        }

        res.json({
            success: true,
            data: {
                totalMembers,
                totalCompetitions,
                totalEvents,
                pendingAttendance,
                totalApplications,
                pendingApplications,
                adminInfo
            }
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, error: error.message });
        }
        logger.error('Error fetching dashboard stats:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch dashboard statistics'
        });
    }
};

/**
 * Get all competitions
 */
const getCompetitions = async (req, res) => {
    try {
        const { page, limit, offset } = parsePagination(req.query);
        const seasonFilter = await resolveSeasonFilter(req.query);
        const include = [];
        if (seasonFilter.includeSeason) {
            include.push(seasonInclude());
        }
        const { rows: competitions, count: total } = await Competition.findAndCountAll({
            where: seasonFilter.where,
            include,
            order: [['created_at', 'DESC']],
            limit,
            offset,
            distinct: true
        });

        res.json({
            success: true,
            data: competitions,
            count: competitions.length,
            pagination: paginationMeta({ page, limit, total })
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, error: error.message });
        }
        logger.error('Error fetching competitions:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch competitions'
        });
    }
};

/**
 * Create a competition
 * Maps frontend form fields to the actual Competition model fields
 */
const createCompetition = async (req, res) => {
    try {
        const {
            title,
            description,
            start_at,
            end_at,
            max_team_size,
            min_team_size,
            max_teams,
            registration_deadline,
            status,
            location_type,
            location_details,
            rules,
            type,
            submission_mode,
            evaluation_mode,
            is_team_based,
            config
        } = req.body;

        if (!title || !description) {
            return res.status(400).json({
                success: false,
                error: 'Title and description are required'
            });
        }

        if (!start_at || !end_at) {
            return res.status(400).json({
                success: false,
                error: 'Start date and end date are required'
            });
        }

        const resolvedType = type || 'project';
        let resolvedSubmission = submission_mode ?? 'upload';
        let resolvedEvaluation = evaluation_mode ?? 'manual';
        if (resolvedType === 'quiz' || resolvedType === 'external') {
            resolvedSubmission = 'none';
            resolvedEvaluation = 'none';
        }

        const effectiveIsTeamBased = is_team_based !== undefined ? Boolean(is_team_based) : true;
        let minSize = min_team_size || 1;
        let maxSize = max_team_size || 4;
        if (!effectiveIsTeamBased) {
            minSize = 1;
            maxSize = 1;
        }

        const season_id = await resolveSeasonIdForWrite(req.body, req.query);

        const competition = await Competition.create({
            title,
            description,
            start_at,
            end_at,
            max_team_size: maxSize,
            min_team_size: minSize,
            max_teams:
                max_teams === '' || max_teams == null
                    ? null
                    : Number(max_teams),
            registration_deadline:
                registration_deadline === '' || registration_deadline == null
                    ? null
                    : registration_deadline,
            status: status || 'draft',
            location_type: location_type || 'on-campus',
            location_details: location_details || null,
            rules: (rules != null && String(rules).trim() !== '') ? String(rules).trim() : '',
            type: resolvedType,
            submission_mode: resolvedSubmission,
            evaluation_mode: resolvedEvaluation,
            is_team_based: effectiveIsTeamBased,
            config: config ?? null,
            created_by: req.user.user_id,
            season_id
        });

        await ensureQuizForCompetition(competition.get({ plain: true }), req.user.user_id);

        // Log notification
        await logAdminAction(
            'competition_created',
            `Created competition "${title}"`,
            req,
            'competition',
            competition.competition_id
        );

        res.status(201).json({
            success: true,
            data: competition
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, error: error.message });
        }
        logger.error('Error creating competition:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to create competition'
        });
    }
};

/**
 * Update a competition
 */
const updateCompetition = async (req, res) => {
    try {
        const { id } = req.params;
        const competition = await Competition.findByPk(id);

        if (!competition) {
            return res.status(404).json({
                success: false,
                error: 'Competition not found'
            });
        }

        const {
            title,
            description,
            start_at,
            end_at,
            max_team_size,
            min_team_size,
            max_teams,
            registration_deadline,
            status,
            location_type,
            location_details,
            rules,
            type,
            submission_mode,
            evaluation_mode,
            is_team_based,
            config
        } = req.body;

        const updates = {};

        if (title !== undefined) updates.title = title;
        if (description !== undefined) updates.description = description;
        if (start_at !== undefined) updates.start_at = start_at;
        if (end_at !== undefined) updates.end_at = end_at;
        if (max_teams !== undefined) {
            updates.max_teams =
                max_teams === '' || max_teams == null ? null : Number(max_teams);
        }
        if (registration_deadline !== undefined) {
            updates.registration_deadline =
                registration_deadline === '' || registration_deadline == null
                    ? null
                    : registration_deadline;
        }
        if (status !== undefined) updates.status = status;
        if (location_type !== undefined) updates.location_type = location_type;
        if (location_details !== undefined) updates.location_details = location_details;
        if (rules !== undefined) {
            updates.rules =
                rules != null && String(rules).trim() !== '' ? String(rules).trim() : '';
        }
        if (type !== undefined) updates.type = type;
        if (config !== undefined) updates.config = config ?? null;

        const nextType = updates.type !== undefined ? updates.type : competition.type;
        if (nextType === 'quiz' || nextType === 'external') {
            updates.submission_mode = 'none';
            updates.evaluation_mode = 'none';
        } else {
            if (submission_mode !== undefined) updates.submission_mode = submission_mode;
            if (evaluation_mode !== undefined) updates.evaluation_mode = evaluation_mode;
        }

        const effectiveIsTeamBased =
            is_team_based !== undefined ? Boolean(is_team_based) : Boolean(competition.is_team_based);
        if (is_team_based !== undefined) {
            updates.is_team_based = effectiveIsTeamBased;
        }

        if (!effectiveIsTeamBased) {
            updates.min_team_size = 1;
            updates.max_team_size = 1;
        } else {
            if (min_team_size !== undefined) updates.min_team_size = min_team_size;
            if (max_team_size !== undefined) updates.max_team_size = max_team_size;
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No fields to update'
            });
        }

        await competition.update(updates);
        await competition.reload();
        await ensureQuizForCompetition(competition.get({ plain: true }), req.user.user_id);

        // Log notification
        await logAdminAction(
            'competition_updated',
            `Updated competition "${competition.title}"`,
            req,
            'competition',
            competition.competition_id
        );

        res.json({
            success: true,
            data: competition
        });
    } catch (error) {
        logger.error('Error updating competition:', error);
        if (error?.name === 'SequelizeValidationError' || error?.name === 'SequelizeDatabaseError') {
            return res.status(400).json({
                success: false,
                error: error.message || 'Invalid competition update payload'
            });
        }
        res.status(500).json({
            success: false,
            error: 'Failed to update competition'
        });
    }
};

/**
 * Delete a competition
 */
const deleteCompetition = async (req, res) => {
    try {
        const { id } = req.params;
        const competition = await Competition.findByPk(id);

        if (!competition) {
            return res.status(404).json({
                success: false,
                error: 'Competition not found'
            });
        }

        const title = competition.title;
        await competition.destroy();

        // Log notification
        await logAdminAction(
            'competition_deleted',
            `Deleted competition "${title}"`,
            req,
            'competition',
            parseInt(id)
        );

        res.json({
            success: true,
            message: 'Competition deleted successfully'
        });
    } catch (error) {
        logger.error('Error deleting competition:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete competition'
        });
    }
};

/**
 * Get judge assignment candidates and selected board judges for a competition.
 */
const getCompetitionJudges = async (req, res) => {
    try {
        const { id } = req.params;
        const competition = await Competition.findByPk(id, {
            attributes: ['competition_id', 'title', 'type', 'evaluation_mode', 'config', 'season_id']
        });
        if (!competition) {
            return res.status(404).json({ success: false, error: 'Competition not found' });
        }

        const boardWhere = { user_id: { [Op.ne]: null } };
        if (competition.season_id != null) {
            boardWhere.season_id = competition.season_id;
        }

        const boardRows = await Board.findAll({
            where: boardWhere,
            attributes: ['board_id', 'user_id', 'full_name', 'position', 'department_id', 'email', 'season_id'],
            order: [['position', 'ASC'], ['full_name', 'ASC']]
        });

        const config = parseCompetitionConfig(competition.config) || {};
        const assigned = Array.isArray(config?.judging?.assigned_board_user_ids)
            ? config.judging.assigned_board_user_ids.map((x) => Number(x)).filter((x) => Number.isFinite(x))
            : [];

        return res.json({
            success: true,
            data: {
                competition: {
                    competition_id: competition.competition_id,
                    title: competition.title,
                    type: competition.type,
                    evaluation_mode: competition.evaluation_mode
                },
                assigned_board_user_ids: assigned,
                board_candidates: boardRows.map((row) => ({
                    board_id: row.board_id,
                    user_id: row.user_id,
                    full_name: row.full_name,
                    position: row.position,
                    department_id: row.department_id,
                    email: row.email
                }))
            }
        });
    } catch (error) {
        logger.error('Error fetching competition judges:', error);
        return res.status(500).json({ success: false, error: 'Failed to fetch competition judges' });
    }
};

/**
 * Assign board members who can judge this competition.
 */
const updateCompetitionJudges = async (req, res) => {
    try {
        const { id } = req.params;
        const { assigned_board_user_ids } = req.body || {};

        const competition = await Competition.findByPk(id, {
            attributes: ['competition_id', 'title', 'type', 'evaluation_mode', 'config', 'season_id']
        });
        if (!competition) {
            return res.status(404).json({ success: false, error: 'Competition not found' });
        }

        if (!['project', 'task_quiz'].includes(competition.type)) {
            return res.status(400).json({
                success: false,
                error: 'Judge assignment is only available for project and task_quiz competitions'
            });
        }
        if (!['manual', 'hybrid'].includes(competition.evaluation_mode)) {
            return res.status(400).json({
                success: false,
                error: 'Judge assignment is available only for manual and hybrid evaluation modes'
            });
        }

        if (!Array.isArray(assigned_board_user_ids)) {
            return res.status(400).json({
                success: false,
                error: 'assigned_board_user_ids must be an array of user ids'
            });
        }

        const normalizedIds = [...new Set(
            assigned_board_user_ids.map((x) => Number(x)).filter((x) => Number.isFinite(x))
        )];

        if (normalizedIds.length > 0) {
            const boardMatchWhere = {
                user_id: { [Op.in]: normalizedIds }
            };
            if (competition.season_id != null) {
                boardMatchWhere.season_id = competition.season_id;
            }
            const boardMatches = await Board.findAll({
                where: boardMatchWhere,
                attributes: ['user_id']
            });
            const validBoardUserIds = new Set(boardMatches.map((x) => Number(x.user_id)));
            const invalid = normalizedIds.filter((x) => !validBoardUserIds.has(x));
            if (invalid.length > 0) {
                return res.status(400).json({
                    success: false,
                    error: `Some users are not board members for this competition's season: ${invalid.join(', ')}`
                });
            }
        }

        const config = parseCompetitionConfig(competition.config) || {};
        config.judging = config.judging || {};
        config.judging.assigned_board_user_ids = normalizedIds;
        await competition.update({ config: writeCompetitionConfig(config) });
        await competition.reload();

        await logAdminAction(
            'competition_judges_updated',
            `Updated judge assignments for "${competition.title}"`,
            req,
            'competition',
            competition.competition_id
        );

        return res.json({
            success: true,
            data: {
                competition_id: competition.competition_id,
                assigned_board_user_ids: normalizedIds
            }
        });
    } catch (error) {
        logger.error('Error updating competition judges:', error);
        return res.status(500).json({ success: false, error: 'Failed to update competition judges' });
    }
};

/**
 * Get all attendance requests
 */
const getAttendanceRequests = async (req, res) => {
    try {
        const { event_id, attended, date, search } = req.query;
        const { page, limit, offset } = parsePagination(req.query);
        const where = {};

        if (event_id) where.event_id = event_id;
        if (attended !== undefined && attended !== '') {
            where.attended = attended === 'true' || attended === true;
        }
        if (date) {
            where.created_at = {
                [Op.gte]: new Date(date),
                [Op.lt]: new Date(new Date(date).getTime() + 24 * 60 * 60 * 1000)
            };
        }

        if (search) {
            let sanitizedSearch = String(search).trim();
            if (sanitizedSearch.length > 100) {
                sanitizedSearch = sanitizedSearch.substring(0, 100);
            }
            sanitizedSearch = sanitizedSearch.replace(/[%_\\]/g, (match) => {
                if (match === '\\') return '\\\\';
                return `\\${match}`;
            });
            where[Op.or] = [
                { full_name: { [Op.like]: `%${sanitizedSearch}%` } },
                { university_id: { [Op.like]: `%${sanitizedSearch}%` } },
                { phone_number: { [Op.like]: `%${sanitizedSearch}%` } },
                { course_code: { [Op.like]: `%${sanitizedSearch}%` } }
            ];
        }

        const { rows: requests, count: total } = await Attendance.findAndCountAll({
            where,
            include: [{
                model: Event,
                as: 'event',
                attributes: ['event_id', 'name', 'event_date']
            }],
            order: [['created_at', 'DESC']],
            limit,
            offset,
            distinct: true
        });

        res.json({
            success: true,
            data: requests,
            count: requests.length,
            pagination: paginationMeta({ page, limit, total })
        });
    } catch (error) {
        logger.error('Error fetching attendance requests:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch attendance requests'
        });
    }
};

/**
 * Update attendance status
 */
const updateAttendanceStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { attended } = req.body;

        const request = await Attendance.findByPk(id);

        if (!request) {
            return res.status(404).json({
                success: false,
                error: 'Attendance request not found'
            });
        }

        await request.update({ attended });

        // Log notification
        await logAdminAction(
            'attendance_updated',
            `${attended ? 'Confirmed' : 'Revoked'} attendance for ${request.full_name || 'a member'}`,
            req,
            'attendance',
            request.request_id
        );

        res.json({
            success: true,
            data: request
        });
    } catch (error) {
        logger.error('Error updating attendance:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update attendance status'
        });
    }
};

/**
 * Get all registrations/applications
 */
const getRegistrations = async (req, res) => {
    try {
        const { status, search } = req.query;
        const { page, limit, offset } = parsePagination(req.query);
        const seasonFilter = await resolveSeasonFilter(req.query);
        const where = { ...seasonFilter.where };

        if (status) where.status = status;
        if (search) {
            where[Op.or] = [
                { full_name: { [Op.like]: `%${search}%` } },
                { email: { [Op.like]: `%${search}%` } },
                { university_id: { [Op.like]: `%${search}%` } }
            ];
        }

        const include = [];
        if (seasonFilter.includeSeason) {
            include.push(seasonInclude());
        }

        const { rows: applications, count: total } = await Application.findAndCountAll({
            where,
            include,
            order: [['created_at', 'DESC']],
            limit,
            offset,
            distinct: true
        });

        res.json({
            success: true,
            data: applications,
            count: applications.length,
            pagination: paginationMeta({ page, limit, total })
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, error: error.message });
        }
        logger.error('Error fetching registrations:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch registrations'
        });
    }
};

/**
 * Update registration status
 */
const updateRegistrationStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        const application = await Application.findByPk(id);

        if (!application) {
            return res.status(404).json({
                success: false,
                error: 'Application not found'
            });
        }

        await application.update({ status });

        // Log notification
        await logAdminAction(
            `registration_${status}`,
            `${status.charAt(0).toUpperCase() + status.slice(1)} application from ${application.full_name || 'applicant'}`,
            req,
            'registration',
            application.application_id
        );

        res.json({
            success: true,
            data: application
        });
    } catch (error) {
        logger.error('Error updating registration:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update registration status'
        });
    }
};

/**
 * Get admin notifications
 */
const getNotifications = async (req, res) => {
    try {
        const boardMember = req.boardMember;
        const position = String(boardMember?.position || '').trim();
        if (position !== 'President' && position !== 'Vice President') {
            return res.status(403).json({
                success: false,
                error: 'Access denied. Notifications are restricted to President and Vice President roles.'
            });
        }

        const { page, limit, offset } = parsePagination(req.query, { defaultLimit: 50 });
        const seasonFilter = await resolveSeasonFilter(req.query);
        const include = [];
        if (seasonFilter.includeSeason) {
            include.push(seasonInclude());
        }

        const { rows: notifications, count: total } = await AdminNotification.findAndCountAll({
            where: seasonFilter.where,
            include,
            order: [['created_at', 'DESC']],
            limit,
            offset,
            distinct: true
        });

        res.json({
            success: true,
            data: notifications,
            count: notifications.length,
            pagination: paginationMeta({ page, limit, total })
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, error: error.message });
        }
        logger.error('Error fetching notifications:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch notifications'
        });
    }
};

/**
 * Get all suggestions (admin)
 */
const getSuggestions = async (req, res) => {
    try {
        const { page, limit, offset } = parsePagination(req.query);
        const seasonFilter = await resolveSeasonFilter(req.query);
        const memberInclude = {
            model: Member,
            as: 'member',
            attributes: ['member_id', 'full_name', 'email', 'university_id', 'season_id'],
            required: false
        };
        // When a specific season is selected, only show suggestions tied to that season's members
        // (guest/anonymous with no member stay visible under season_id=all only).
        if (seasonFilter.where.season_id != null) {
            memberInclude.required = true;
            memberInclude.where = { season_id: seasonFilter.where.season_id };
        }
        const { rows: suggestions, count: total } = await Suggestion.findAndCountAll({
            include: [memberInclude],
            order: [['created_at', 'DESC']],
            limit,
            offset,
            distinct: true
        });
        res.json({
            success: true,
            data: suggestions,
            count: suggestions.length,
            pagination: paginationMeta({ page, limit, total })
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, error: error.message });
        }
        logger.error('Error fetching suggestions:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch suggestions' });
    }
};

/**
 * Get all event feedback (admin)
 */
const getEventFeedbackAll = async (req, res) => {
    try {
        const { page, limit, offset } = parsePagination(req.query);
        const seasonFilter = await resolveSeasonFilter(req.query);
        const eventInclude = {
            model: Event,
            as: 'event',
            attributes: ['event_id', 'name', 'event_date', 'season_id'],
            required: true
        };
        if (seasonFilter.where.season_id != null) {
            eventInclude.where = { season_id: seasonFilter.where.season_id };
        }
        const { rows: feedbacks, count: total } = await EventFeedback.findAndCountAll({
            include: [eventInclude],
            order: [['created_at', 'DESC']],
            limit,
            offset,
            distinct: true
        });
        res.json({
            success: true,
            data: feedbacks,
            count: feedbacks.length,
            pagination: paginationMeta({ page, limit, total })
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, error: error.message });
        }
        logger.error('Error fetching feedback:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch feedback' });
    }
};

const deleteSuggestion = async (req, res) => {
    try {
        const { id } = req.params;
        const suggestion = await Suggestion.findByPk(id);
        if (!suggestion) {
            return res.status(404).json({ success: false, error: 'Suggestion not found' });
        }
        await suggestion.destroy();
        await logAdminAction(
            'suggestion_deleted',
            `Deleted suggestion #${id}`,
            req,
            'suggestion',
            id
        );
        res.json({ success: true, message: 'Suggestion deleted' });
    } catch (error) {
        logger.error('Error deleting suggestion:', error);
        res.status(500).json({ success: false, error: 'Failed to delete suggestion' });
    }
};

/**
 * Unified feedback viewer for admin: courses, lessons, events, competitions, and general.
 * GET /api/admin/feedbacks
 */
const getAdminFeedbacks = async (req, res) => {
    try {
        const { page, limit, offset } = parsePagination(req.query);
        const { target_type, target_id, rating, search, startDate, endDate } = req.query;

        const where = {};
        if (target_type && target_type !== 'all') {
            where.target_type = String(target_type).toLowerCase();
        }
        if (target_id) {
            const parsedId = parseInt(target_id, 10);
            if (!isNaN(parsedId)) where.target_id = parsedId;
        }
        if (rating) {
            const parsedRating = parseInt(rating, 10);
            if (!isNaN(parsedRating) && parsedRating >= 1 && parsedRating <= 5) {
                where.rating = parsedRating;
            }
        }
        if (startDate || endDate) {
            where.created_at = {};
            if (startDate) where.created_at[Op.gte] = new Date(startDate);
            if (endDate) where.created_at[Op.lte] = new Date(endDate);
        }
        if (search && String(search).trim()) {
            const term = `%${String(search).trim()}%`;
            where[Op.or] = [
                { feedback: { [Op.like]: term } },
                { positives: { [Op.like]: term } },
                { negatives: { [Op.like]: term } },
                { name: { [Op.like]: term } },
                { email: { [Op.like]: term } }
            ];
        }

        const { rows: feedbacks, count: total } = await Feedback.findAndCountAll({
            where,
            include: [
                {
                    model: User,
                    as: 'user',
                    attributes: ['user_id', 'full_name', 'email'],
                    required: false
                },
                {
                    model: Course,
                    as: 'course',
                    attributes: ['course_id', 'title'],
                    required: false
                },
                {
                    model: Event,
                    as: 'event',
                    attributes: ['event_id', 'name'],
                    required: false
                },
                {
                    model: CourseLesson,
                    as: 'lesson',
                    attributes: ['lesson_id', 'title', 'course_id'],
                    required: false,
                    include: [
                        {
                            model: Course,
                            as: 'course',
                            attributes: ['course_id', 'title'],
                            required: false
                        }
                    ]
                },
                {
                    model: Competition,
                    as: 'competition',
                    attributes: ['competition_id', 'title'],
                    required: false
                }
            ],
            order: [['created_at', 'DESC']],
            limit,
            offset,
            distinct: true
        });

        res.json({
            success: true,
            data: feedbacks,
            count: feedbacks.length,
            pagination: paginationMeta({ page, limit, total })
        });
    } catch (error) {
        logger.error('Error fetching admin feedbacks:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to fetch feedbacks' });
    }
};

/**
 * Performance and analytics for activities and feedback.
 * GET /api/admin/feedbacks/stats
 */
const getAdminFeedbackStats = async (req, res) => {
    try {
        const feedbacks = await Feedback.findAll({
            attributes: ['feedback_id', 'target_type', 'target_id', 'rating', 'positives', 'negatives', 'created_at']
        });

        const totalCount = feedbacks.length;
        const rated = feedbacks.filter((f) => f.rating != null && f.rating >= 1 && f.rating <= 5);
        const overallAverageRating = rated.length > 0 
            ? Number((rated.reduce((a, b) => a + b.rating, 0) / rated.length).toFixed(1))
            : null;

        const byType = {};
        for (const type of ['general', 'course', 'event', 'lesson', 'competition']) {
            const items = feedbacks.filter((f) => f.target_type === type);
            const ratedItems = items.filter((f) => f.rating != null && f.rating >= 1 && f.rating <= 5);
            byType[type] = {
                count: items.length,
                avgRating: ratedItems.length > 0 
                    ? Number((ratedItems.reduce((a, b) => a + b.rating, 0) / ratedItems.length).toFixed(1))
                    : null
            };
        }

        const ratingDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        for (const f of rated) {
            ratingDistribution[f.rating] = (ratingDistribution[f.rating] || 0) + 1;
        }

        const countsWithPositives = feedbacks.filter((f) => f.positives && f.positives.trim()).length;
        const countsWithNegatives = feedbacks.filter((f) => f.negatives && f.negatives.trim()).length;

        res.json({
            success: true,
            data: {
                totalCount,
                ratedCount: rated.length,
                overallAverageRating,
                byType,
                ratingDistribution,
                countsWithPositives,
                countsWithNegatives
            }
        });
    } catch (error) {
        logger.error('Error fetching admin feedback stats:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch feedback stats' });
    }
};

const deleteAdminFeedback = async (req, res) => {
    try {
        const { id } = req.params;
        const feedback = await Feedback.findByPk(id);
        if (!feedback) {
            const legacy = await EventFeedback.findByPk(id);
            if (legacy) {
                await legacy.destroy();
                await logAdminAction('feedback_deleted', `Deleted legacy event feedback #${id}`, req, 'feedback', id);
                return res.json({ success: true, message: 'Feedback deleted' });
            }
            return res.status(404).json({ success: false, error: 'Feedback not found' });
        }
        await feedback.destroy();
        await logAdminAction(
            'feedback_deleted',
            `Deleted activity feedback #${id} (${feedback.target_type})`,
            req,
            'feedback',
            id
        );
        res.json({ success: true, message: 'Feedback deleted' });
    } catch (error) {
        logger.error('Error deleting feedback:', error);
        res.status(500).json({ success: false, error: 'Failed to delete feedback' });
    }
};

// ============================================
// Teams CRUD (Admin)
// ============================================

/**
 * Get teams for a specific competition
 */
const getCompetitionTeams = async (req, res) => {
    try {
        const { id } = req.params;
        const { page, limit, offset } = parsePagination(req.query);
        const hasTeamMemberPhone = await hasColumn(sequelize, 'team_members', 'phone_number');
        const teamMemberPhoneSelect = hasTeamMemberPhone ? 'tm.phone_number' : 'NULL AS phone_number';

        const countRows = await sequelize.query(
            `SELECT COUNT(*) AS total FROM teams WHERE competition_id = ?`,
            {
                replacements: [id],
                type: QueryTypes.SELECT
            }
        );
        const total = Number(countRows[0]?.total) || 0;

        const rows = await sequelize.query(
            `SELECT t.team_id,
                    t.competition_id,
                    t.team_name,
                    t.is_locked,
                    t.created_at,
                    t.created_by_user_id,
                    u.full_name AS creator_full_name,
                    u.email AS creator_email,
                    (SELECT COUNT(*) FROM team_members tm WHERE tm.team_id = t.team_id) AS member_count,
                    (SELECT COUNT(*) FROM team_invitations ti
                     WHERE ti.team_id = t.team_id AND ti.status = 'pending') AS pending_invitations_count,
                    (SELECT ti2.invited_name FROM team_invitations ti2
                     WHERE ti2.team_id = t.team_id ORDER BY ti2.invitation_id ASC LIMIT 1) AS guest_contact_name
             FROM teams t
             LEFT JOIN users u ON t.created_by_user_id = u.user_id
             WHERE t.competition_id = ?
             ORDER BY t.created_at DESC
             LIMIT ? OFFSET ?`,
            {
                replacements: [id, limit, offset],
                type: QueryTypes.SELECT
            }
        );

        const teamIds = rows.map((row) => row.team_id).filter(Boolean);
        let teamMembersRows = [];
        if (teamIds.length > 0) {
            teamMembersRows = await sequelize.query(
                `SELECT tm.team_id,
                        tm.team_member_id,
                        tm.role,
                        tm.joined_at,
                        ${teamMemberPhoneSelect},
                        u.user_id,
                        u.full_name,
                        u.email,
                        u.university_id
                 FROM team_members tm
                 INNER JOIN users u ON tm.user_id = u.user_id
                 WHERE tm.team_id IN (?)
                 ORDER BY tm.team_id ASC, tm.role DESC, tm.joined_at ASC`,
                {
                    replacements: [teamIds],
                    type: QueryTypes.SELECT
                }
            );
        }

        const teamMembersByTeamId = teamMembersRows.reduce((acc, memberRow) => {
            if (!acc[memberRow.team_id]) acc[memberRow.team_id] = [];
            acc[memberRow.team_id].push({
                team_member_id: memberRow.team_member_id,
                role: memberRow.role,
                joined_at: memberRow.joined_at,
                phone_number: memberRow.phone_number,
                user_id: memberRow.user_id,
                full_name: memberRow.full_name,
                email: memberRow.email,
                university_id: memberRow.university_id
            });
            return acc;
        }, {});

        const teams = rows.map((row) => ({
            team_id: row.team_id,
            competition_id: row.competition_id,
            team_name: row.team_name,
            is_locked: row.is_locked,
            created_at: row.created_at,
            created_by_user_id: row.created_by_user_id,
            member_count: Number(row.member_count) || 0,
            pending_invitations_count: Number(row.pending_invitations_count) || 0,
            creator: row.creator_full_name
                ? { full_name: row.creator_full_name, email: row.creator_email }
                : row.guest_contact_name
                    ? {
                        full_name: `${row.guest_contact_name} (pending signup)`,
                        email: null
                    }
                    : null,
            members: teamMembersByTeamId[row.team_id] || []
        }));

        res.json({
            success: true,
            data: teams,
            count: teams.length,
            pagination: paginationMeta({ page, limit, total })
        });
    } catch (error) {
        logger.error('Error fetching teams:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch teams' });
    }
};

/**
 * Admin create team directly
 */
const createAdminTeam = async (req, res) => {
    try {
        const { id } = req.params; // competition_id
        const { team_name, is_locked } = req.body;

        const competition = await Competition.findByPk(id);
        if (!competition) {
            return res.status(404).json({ success: false, error: 'Competition not found' });
        }

        // Check if team name exists in this competition
        const existingTeam = await Team.findOne({
            where: { competition_id: id, team_name }
        });

        if (existingTeam) {
            return res.status(400).json({ success: false, error: 'Team name already exists in this competition' });
        }

        const team = await Team.create({
            competition_id: id,
            team_name,
            is_locked: is_locked || false,
            created_by_user_id: req.user.user_id // The admin creating it
        });

        await logAdminAction(
            'team_created',
            `Created team "${team_name}" in ${competition.title}`,
            req,
            'team',
            team.team_id
        );

        res.status(201).json({ success: true, data: team });
    } catch (error) {
        logger.error('Error creating team:', error);
        res.status(500).json({ success: false, error: 'Failed to create team' });
    }
};

/**
 * Admin update team
 */
const updateAdminTeam = async (req, res) => {
    try {
        const { id } = req.params; // team_id
        const { team_name, is_locked } = req.body;

        const team = await Team.findByPk(id);
        if (!team) {
            return res.status(404).json({ success: false, error: 'Team not found' });
        }

        await team.update({
            team_name: team_name || team.team_name,
            is_locked: is_locked !== undefined ? is_locked : team.is_locked
        });

        await logAdminAction(
            'team_updated',
            `Updated team "${team.team_name}"`,
            req,
            'team',
            team.team_id
        );

        res.json({ success: true, data: team });
    } catch (error) {
        logger.error('Error updating team:', error);
        res.status(500).json({ success: false, error: 'Failed to update team' });
    }
};

/**
 * Admin delete team
 */
const deleteAdminTeam = async (req, res) => {
    try {
        const { id } = req.params; // team_id

        const team = await Team.findByPk(id);
        if (!team) {
            return res.status(404).json({ success: false, error: 'Team not found' });
        }

        const teamName = team.team_name;
        await team.destroy();

        await logAdminAction(
            'team_deleted',
            `Deleted team "${teamName}"`,
            req,
            'team',
            id
        );

        res.json({ success: true, message: 'Team deleted successfully' });
    } catch (error) {
        logger.error('Error deleting team:', error);
        res.status(500).json({ success: false, error: 'Failed to delete team' });
    }
};

/**
 * Admin get full team details (accepted + pending)
 */
const getAdminTeamDetails = async (req, res) => {
    try {
        const { id } = req.params; // team_id
        const [hasTeamMemberPhone, hasInvitationPhone] = await Promise.all([
            hasColumn(sequelize, 'team_members', 'phone_number'),
            hasColumn(sequelize, 'team_invitations', 'phone_number')
        ]);
        const teamMemberPhoneSelect = hasTeamMemberPhone ? 'tm.phone_number' : 'NULL AS phone_number';
        const invitationPhoneSelect = hasInvitationPhone ? 'ti.phone_number' : 'NULL AS phone_number';
        const teamRows = await sequelize.query(
            `SELECT t.team_id, t.competition_id, t.team_name, t.is_locked, t.created_at
             FROM teams t
             WHERE t.team_id = ?
             LIMIT 1`,
            {
                replacements: [id],
                type: QueryTypes.SELECT
            }
        );

        if (!teamRows || teamRows.length === 0) {
            return res.status(404).json({ success: false, error: 'Team not found' });
        }

        const members = await sequelize.query(
            `SELECT tm.team_member_id,
                    tm.team_id,
                    tm.user_id,
                    tm.role,
                    tm.joined_at,
                    u.full_name,
                    u.email,
                    u.university_id,
                    ${teamMemberPhoneSelect}
             FROM team_members tm
             INNER JOIN users u ON tm.user_id = u.user_id
             WHERE tm.team_id = ?
             ORDER BY tm.role DESC, tm.joined_at ASC`,
            {
                replacements: [id],
                type: QueryTypes.SELECT
            }
        );

        const pendingInvitations = await sequelize.query(
            `SELECT ti.invitation_id,
                    ti.team_id,
                    ti.invited_email,
                    ti.invited_name,
                    ti.invited_university_id,
                    ${invitationPhoneSelect},
                    ti.status,
                    ti.expires_at,
                    ti.invited_at AS created_at
             FROM team_invitations ti
             WHERE ti.team_id = ? AND ti.status = 'pending'
             ORDER BY ti.invited_at ASC`,
            {
                replacements: [id],
                type: QueryTypes.SELECT
            }
        );

        res.json({
            success: true,
            data: {
                ...teamRows[0],
                members,
                pending_invitations: pendingInvitations
            }
        });
    } catch (error) {
        logger.error('Error fetching admin team details:', error);
        res.status(500).json({ success: false, error: 'Failed to fetch team details' });
    }
};

/**
 * Admin remove a member from team
 */
const removeAdminTeamMember = async (req, res) => {
    try {
        const { teamId, teamMemberId } = req.params;
        const rows = await sequelize.query(
            `SELECT tm.team_member_id, tm.team_id, tm.user_id, tm.role, t.team_name, u.full_name
             FROM team_members tm
             INNER JOIN teams t ON t.team_id = tm.team_id
             LEFT JOIN users u ON u.user_id = tm.user_id
             WHERE tm.team_member_id = ? AND tm.team_id = ?
             LIMIT 1`,
            {
                replacements: [teamMemberId, teamId],
                type: QueryTypes.SELECT
            }
        );

        if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Team member not found' });
        }

        const member = rows[0];
        await sequelize.query(
            `DELETE FROM team_members WHERE team_member_id = ?`,
            {
                replacements: [teamMemberId],
                type: QueryTypes.DELETE
            }
        );

        await logAdminAction(
            'team_member_removed',
            `Removed ${member.full_name || `user ${member.user_id}`} from team "${member.team_name}"`,
            req,
            'team',
            teamId
        );

        res.json({ success: true, message: 'Team member removed' });
    } catch (error) {
        logger.error('Error removing team member (admin):', error);
        res.status(500).json({ success: false, error: 'Failed to remove team member' });
    }
};

/**
 * Admin update team member profile info
 */
const updateAdminTeamMember = async (req, res) => {
    try {
        const { teamId, teamMemberId } = req.params;
        const { full_name, email, university_id } = req.body || {};

        const rows = await sequelize.query(
            `SELECT tm.team_member_id, tm.team_id, tm.user_id, t.team_name
             FROM team_members tm
             INNER JOIN teams t ON t.team_id = tm.team_id
             WHERE tm.team_member_id = ? AND tm.team_id = ?
             LIMIT 1`,
            {
                replacements: [teamMemberId, teamId],
                type: QueryTypes.SELECT
            }
        );

        if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Team member not found' });
        }

        const member = rows[0];
        const updatePayload = {};

        if (typeof full_name === 'string' && full_name.trim()) {
            updatePayload.full_name = full_name.trim();
        }

        if (typeof email === 'string' && email.trim()) {
            updatePayload.email = email.trim().toLowerCase();
        }

        if (typeof university_id === 'string') {
            updatePayload.university_id = university_id.trim() || null;
        }

        if (Object.keys(updatePayload).length === 0) {
            return res.status(400).json({ success: false, error: 'No valid member fields to update' });
        }

        const [affectedCount] = await User.update(updatePayload, {
            where: { user_id: member.user_id }
        });

        if (!affectedCount) {
            return res.status(404).json({ success: false, error: 'User record not found' });
        }

        const user = await User.findByPk(member.user_id, {
            attributes: ['user_id', 'full_name', 'email', 'university_id']
        });

        await logAdminAction(
            'team_member_updated',
            `Updated member info in team "${member.team_name}"`,
            req,
            'team',
            teamId
        );

        res.json({
            success: true,
            data: {
                team_member_id: Number(teamMemberId),
                team_id: Number(teamId),
                ...user?.toJSON?.()
            }
        });
    } catch (error) {
        logger.error('Error updating team member (admin):', error);
        if (error?.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({
                success: false,
                error: 'Email or university ID already exists for another account'
            });
        }
        res.status(500).json({ success: false, error: 'Failed to update team member' });
    }
};

/**
 * Admin cancel a pending invitation
 */
const cancelAdminTeamInvitation = async (req, res) => {
    try {
        const { teamId, invitationId } = req.params;
        const rows = await sequelize.query(
            `SELECT ti.invitation_id, ti.team_id, ti.invited_email, t.team_name
             FROM team_invitations ti
             INNER JOIN teams t ON t.team_id = ti.team_id
             WHERE ti.invitation_id = ? AND ti.team_id = ?
             LIMIT 1`,
            {
                replacements: [invitationId, teamId],
                type: QueryTypes.SELECT
            }
        );

        if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Invitation not found' });
        }

        await sequelize.query(
            `DELETE FROM team_invitations WHERE invitation_id = ? AND status = 'pending'`,
            {
                replacements: [invitationId],
                type: QueryTypes.DELETE
            }
        );

        await logAdminAction(
            'team_invitation_cancelled',
            `Cancelled pending invitation (${rows[0].invited_email}) for team "${rows[0].team_name}"`,
            req,
            'team',
            teamId
        );

        res.json({ success: true, message: 'Invitation cancelled' });
    } catch (error) {
        logger.error('Error cancelling invitation (admin):', error);
        res.status(500).json({ success: false, error: 'Failed to cancel invitation' });
    }
};

module.exports = {
    getAdminAccess,
    getDashboardStats,
    getCompetitions,
    createCompetition,
    updateCompetition,
    deleteCompetition,
    getAttendanceRequests,
    updateAttendanceStatus,
    getRegistrations,
    updateRegistrationStatus,
    getNotifications,
    getSuggestions,
    getEventFeedbackAll,
    getAdminFeedbacks,
    getAdminFeedbackStats,
    deleteSuggestion,
    deleteAdminFeedback,
    getCompetitionTeams,
    getCompetitionJudges,
    createAdminTeam,
    updateAdminTeam,
    deleteAdminTeam,
    getAdminTeamDetails,
    updateAdminTeamMember,
    removeAdminTeamMember,
    cancelAdminTeamInvitation,
    updateCompetitionJudges,
    logAdminAction
};
