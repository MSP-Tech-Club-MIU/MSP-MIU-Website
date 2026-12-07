import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import SEO from '../components/SEO';
import ApiService from '../services/api';
import PageLoader from '../components/PageLoader';
import BackButton from '../components/BackButton';
import './CreateTeam.css';
import { FiUsers, FiMail, FiPlusCircle, FiX, FiAlertCircle } from 'react-icons/fi';

/** Non-team-based (individual) competition — DB column `is_team_based` false */
const isSoloStyleCompetition = (c) => c && (c.is_team_based === false || c.is_team_based === 0);

const normalizeEgyptianPhoneNumber = (phone) => {
  const ascii = String(phone || '')
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 1776));
  let digits = ascii.replace(/\D/g, '');
  if (digits.startsWith('0020')) digits = digits.slice(4);
  else if (digits.startsWith('20')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = digits.slice(1);
  if (!/^1[0125]\d{8}$/.test(digits)) return '';
  return `+20${digits}`;
};

const CreateTeam = () => {
  const { id: competitionId } = useParams();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [accountLoading, setAccountLoading] = useState(() => ApiService.isAuthenticated());
  const [submitting, setSubmitting] = useState(false);
  const [competition, setCompetition] = useState(null);
  const [error, setError] = useState(null);
  const [teamName, setTeamName] = useState('');
  const [leaderData, setLeaderData] = useState({
    name: '',
    university_id: '',
    email: '',
    phone_number: ''
  });
  const [account, setAccount] = useState(null);
  const [leaderMode, setLeaderMode] = useState('other');
  const [creatorJoins, setCreatorJoins] = useState(false);
  const [creatorPhoneNumber, setCreatorPhoneNumber] = useState('');
  const [teamMembers, setTeamMembers] = useState([]);
  const [formErrors, setFormErrors] = useState({});

  useEffect(() => {
    const fetchCompetition = async () => {
      try {
        setLoading(true);
        const data = await ApiService.getCompetitionById(competitionId);
        setCompetition(data);
        
        // Individual competitions: solo registration flow
        if (isSoloStyleCompetition(data)) {
          // Set loading to false to show the form briefly before redirect
          setLoading(false);
          return; // Let the user fill the form for solo registration
        }
        
        // Initialize team members array based on minimum team size
        // min_team_size includes the leader, so we need (min_team_size - 1) member cards
        const minMembers = Math.max((data.min_team_size || 2) - 1, 1);
        setTeamMembers(Array(minMembers).fill(null).map(() => ({
          name: '',
          university_id: '',
          email: '',
          phone_number: ''
        })));
      } catch (err) {
        console.error('Error fetching competition:', err);
        setError(err.message || 'Failed to load competition');
      } finally {
        setLoading(false);
      }
    };

    fetchCompetition();
  }, [competitionId]);

  // Signed-in users get the option to use their account as the team leader.
  useEffect(() => {
    let cancelled = false;

    const loadAccount = async () => {
      if (!ApiService.isAuthenticated()) {
        setAccountLoading(false);
        return;
      }

      try {
        const profile = await ApiService.getProfile();
        if (cancelled || !profile) return;

        setAccount(profile);
        setLeaderMode('self');
        setLeaderData({
          name: profile.full_name || '',
          university_id: profile.university_id || '',
          email: profile.email || '',
          phone_number: profile.phone_number || ''
        });
      } catch (err) {
        // Not fatal: the user can still type leader details manually.
        console.error('Unable to load account details for team creation:', err);
      } finally {
        if (!cancelled) setAccountLoading(false);
      }
    };

    loadAccount();
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep the number of member cards within the competition limit when the
  // signed-in user decides to join a team led by somebody else.
  useEffect(() => {
    if (!competition || isSoloStyleCompetition(competition)) return;

    const maxAdditionalMembers = Math.max(
      0,
      (competition.max_team_size || 1) - 1 - (creatorJoins ? 1 : 0)
    );

    setTeamMembers((prev) => {
      if (prev.length <= maxAdditionalMembers) return prev;

      const next = [...prev];
      while (
        next.length > maxAdditionalMembers &&
        !next[next.length - 1].name.trim() &&
        !next[next.length - 1].university_id.trim() &&
        !next[next.length - 1].email.trim() &&
        !(next[next.length - 1].phone_number || '').trim()
      ) {
        next.pop();
      }

      return next.length === prev.length ? prev : next;
    });
  }, [competition, creatorJoins]);

  const addMemberField = () => {
    if (teamMembers.length < (competition?.max_team_size - 1 || 0)) {
      setTeamMembers([...teamMembers, { name: '', university_id: '', email: '', phone_number: '' }]);
    }
  };

  const removeMemberField = (index) => {
    setTeamMembers(teamMembers.filter((_, i) => i !== index));
  };

  const updateMember = (index, field, value) => {
    const newMembers = [...teamMembers];
    newMembers[index][field] = value;
    setTeamMembers(newMembers);
  };

  const handleLeaderModeChange = (mode) => {
    if (mode === leaderMode) return;

    setLeaderMode(mode);
    setFormErrors((prev) => {
      const next = { ...prev };
      delete next.leaderName;
      delete next.leaderUniversityId;
      delete next.leaderEmail;
      delete next.duplicateEmails;
      delete next.duplicateIds;
      delete next.teamSize;
      return next;
    });

    if (mode === 'self' && account) {
      setLeaderData({
        name: account.full_name || '',
        university_id: account.university_id || '',
        email: account.email || '',
        phone_number: account.phone_number || ''
      });
      setCreatorJoins(false);
    } else {
      setLeaderData({ name: '', university_id: '', email: '', phone_number: '' });
      setCreatorJoins((competition?.max_team_size || 0) > 1);
      setCreatorPhoneNumber(account?.phone_number || '');
    }
  };

  const leaderIsAccount = ApiService.isAuthenticated() && (!account || leaderMode === 'self');
  const maxAdditionalMembers = Math.max(
    0,
    (competition?.max_team_size || 1) - 1 - (creatorJoins ? 1 : 0)
  );

  const validateForm = () => {
    const errors = {};

    // Skip team name validation for solo competitions
    if (!isSoloStyleCompetition(competition)) {
      if (!teamName.trim()) {
        errors.teamName = 'Team name is required';
      } else if (teamName.length < 3) {
        errors.teamName = 'Team name must be at least 3 characters';
      }
    }

    const emailRegex = /^[^\s@]+@miuegypt\.edu\.eg$/i;
    const universityIdRegex = /^\d{4}\/\d{5}$/; // Format: 2023/98765
    
    // Validate leader data
    if (!leaderIsAccount && !leaderData.name.trim()) {
      errors.leaderName = 'Your name is required';
    } else if (!leaderIsAccount && leaderData.name.length < 3) {
      errors.leaderName = 'Name must be at least 3 characters';
    }

    if (!leaderIsAccount && !leaderData.university_id.trim()) {
      errors.leaderUniversityId = 'Your University ID is required';
    } else if (!leaderIsAccount && !universityIdRegex.test(leaderData.university_id)) {
      errors.leaderUniversityId = 'Invalid University ID format';
    }

    if (!leaderIsAccount && !leaderData.email.trim()) {
      errors.leaderEmail = 'Your MIU email is required';
    } else if (!leaderIsAccount && !emailRegex.test(leaderData.email)) {
      errors.leaderEmail = 'Must be a valid @miuegypt.edu.eg email';
    } else if (
      account &&
      leaderMode === 'other' &&
      leaderData.email.trim().toLowerCase() === String(account.email || '').trim().toLowerCase()
    ) {
      errors.leaderEmail = 'That is your account email. Choose "Use my account" instead.';
    }

    if (!leaderData.phone_number.trim()) {
      errors.leaderPhoneNumber = 'Phone number is required';
    } else if (!normalizeEgyptianPhoneNumber(leaderData.phone_number)) {
      errors.leaderPhoneNumber = 'Enter a valid Egyptian mobile number, e.g. 01012345678';
    }
    
    // Skip team validation for solo competitions
    if (isSoloStyleCompetition(competition)) {
      return errors;
    }

    const validMembers = teamMembers.filter(member => 
      member.name.trim() || member.university_id.trim() || member.email.trim()
    );
    
    // Leader + (signed-in creator when joining) + invited members
    const totalMembers = validMembers.length + 1 + (creatorJoins ? 1 : 0);

    if (creatorJoins && competition.max_team_size < 2) {
      errors.teamSize = 'This competition only allows one member, so you cannot join alongside another leader.';
    } else if (totalMembers < competition.min_team_size) {
      errors.teamSize = `Team must have at least ${competition.min_team_size} member${competition.min_team_size > 1 ? 's' : ''}`;
    }

    if (totalMembers > competition.max_team_size) {
      errors.teamSize = `Team cannot exceed ${competition.max_team_size} members`;
    }

    // Validate each member
    teamMembers.forEach((member, index) => {
      const hasAnyData = member.name.trim() || member.university_id.trim() || member.email.trim() || member.phone_number.trim();
      
      if (hasAnyData) {
        // If any field is filled, all fields are required
        if (!member.name.trim()) {
          errors[`name_${index}`] = 'Name is required';
        } else if (member.name.length < 3) {
          errors[`name_${index}`] = 'Name must be at least 3 characters';
        }

        if (!member.university_id.trim()) {
          errors[`university_id_${index}`] = 'University ID is required';
        } else if (!universityIdRegex.test(member.university_id)) {
          errors[`university_id_${index}`] = 'Invalid University ID format';
        }

        if (!member.email.trim()) {
          errors[`email_${index}`] = 'MIU email is required';
        } else if (!emailRegex.test(member.email)) {
          errors[`email_${index}`] = 'Must be a valid @miuegypt.edu.eg email';
        }

        if (!member.phone_number.trim()) {
          errors[`phone_number_${index}`] = 'Phone number is required';
        } else if (!normalizeEgyptianPhoneNumber(member.phone_number)) {
          errors[`phone_number_${index}`] = 'Enter a valid Egyptian mobile number, e.g. 01012345678';
        }
      }
    });

    if (creatorJoins) {
      if (!creatorPhoneNumber.trim()) {
        errors.creatorPhoneNumber = 'Your phone number is required to join the team';
      } else if (!normalizeEgyptianPhoneNumber(creatorPhoneNumber)) {
        errors.creatorPhoneNumber = 'Enter a valid Egyptian mobile number, e.g. 01012345678';
      }
    }

    // Check for duplicate emails (including leader and the joining creator)
    const emails = validMembers.map(m => m.email.toLowerCase()).filter(e => e);
    if (leaderData.email.trim()) {
      emails.push(leaderData.email.toLowerCase());
    }
    if (creatorJoins && account?.email) {
      emails.push(account.email.toLowerCase());
    }
    const uniqueEmails = new Set(emails);
    if (uniqueEmails.size !== emails.length) {
      errors.duplicateEmails = 'Duplicate email addresses detected';
    }

    // Check for duplicate university IDs (including leader and the joining creator)
    const ids = validMembers.map(m => m.university_id).filter(id => id);
    if (leaderData.university_id.trim()) {
      ids.push(leaderData.university_id);
    }
    if (creatorJoins && account?.university_id) {
      ids.push(account.university_id);
    }
    const uniqueIds = new Set(ids);
    if (uniqueIds.size !== ids.length) {
      errors.duplicateIds = 'Duplicate University IDs detected';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      // Auto-generate team name for solo competitions
      const finalTeamName = isSoloStyleCompetition(competition) 
        ? `Solo - ${leaderData.name} - ${Date.now()}`
        : teamName;

      const validMembers = teamMembers.filter(member => 
        member.name.trim() && member.university_id.trim() && member.email.trim()
      );

      // Create team with the selected leader mode.
      const teamData = await ApiService.createTeam({
        competition_id: competitionId,
        team_name: finalTeamName,
        leader_name: leaderData.name,
        leader_university_id: leaderData.university_id,
        leader_email: leaderData.email,
        leader_phone_number: normalizeEgyptianPhoneNumber(leaderData.phone_number),
        members: validMembers.map((member) => ({
          ...member,
          phone_number: normalizeEgyptianPhoneNumber(member.phone_number)
        })),
        leader_mode: leaderIsAccount ? 'self' : 'other',
        add_creator_as_member: !leaderIsAccount && Boolean(account) && creatorJoins,
        creator_phone_number: creatorJoins ? normalizeEgyptianPhoneNumber(creatorPhoneNumber) : ''
      });

      // Team members submitted here are already processed server-side by
      // POST /api/teams (existing users are added; new users get invitations).
      // Do not call inviteToTeam again or it will 400 with "already invited/in a team".

      const creatorIsMember = teamData.creator_is_member === true;

      if (!account && teamData.pending_leader_activation) {
        const message = 'Team created! We emailed the team leader to activate their account and access the team.';

        navigate('/', { state: { message } });
      } else if (creatorIsMember) {
        navigate(`/competitions/${competitionId}/team/${teamData.team_id}`);
      } else {
        const message = teamData.pending_leader_activation
          ? 'Team created! We emailed the team leader to activate their account and access the team.'
          : teamData.message || 'Team created successfully!';

        navigate('/', {
          state: { message }
        });
      }
    } catch (err) {
      console.error('Error creating team:', err);
      setError(err.message || 'Failed to create team');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || accountLoading) {
    return <PageLoader />;
  }

  if (error && !competition) {
    return (
      <section className="CreateTeamPage">
        <BackButton to={`/competitions/${competitionId}`} label="Back to Competition" />
        <div className="CreateTeamPage__error">
          <FiAlertCircle size={60} />
          <h2>Error</h2>
          <p>{error}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="CreateTeamPage">
      <BackButton to={`/competitions/${competitionId}`} label="Back to Competition" />
      <SEO
        title={`${isSoloStyleCompetition(competition) ? 'Join Competition' : 'Create Team'} - ${competition?.title}`}
        description={isSoloStyleCompetition(competition) ? 'Register for the competition' : 'Create a team for the competition'}
      />

      <div className="CreateTeamPage__container">
        <motion.header
          className="CreateTeamPage__header"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <FiUsers size={48} className="CreateTeamPage__icon" />
          <h1 className="CreateTeamPage__title">
            {isSoloStyleCompetition(competition) ? 'Join Competition' : 'Create Your Team'}
          </h1>
          <p className="CreateTeamPage__subtitle">
            {competition?.title}
          </p>
          {!isSoloStyleCompetition(competition) && (
            <div className="CreateTeamPage__teamInfo">
              <span>Team Size: {competition?.min_team_size}-{competition?.max_team_size} members</span>
            </div>
          )}
        </motion.header>

        <motion.form
          className="CreateTeamPage__form"
          onSubmit={handleSubmit}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          {error && (
            <div className="CreateTeamPage__formError">
              <FiAlertCircle size={20} />
              <span>{error}</span>
            </div>
          )}

          {!isSoloStyleCompetition(competition) && (
            <div className="CreateTeamPage__formGroup">
              <label htmlFor="teamName" className="CreateTeamPage__label">
                Team Name <span className="required">*</span>
              </label>
              <input
                type="text"
                id="teamName"
                className={`CreateTeamPage__input ${formErrors.teamName ? 'error' : ''}`}
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Enter your team name"
                disabled={submitting}
              />
              {formErrors.teamName && (
                <span className="CreateTeamPage__fieldError">{formErrors.teamName}</span>
              )}
            </div>
          )}

          <div className="CreateTeamPage__formGroup">
            <label className="CreateTeamPage__label">
              <FiUsers size={18} />
              {isSoloStyleCompetition(competition) ? 'Your Information' : 'Team Leader Information'} <span className="required">*</span>
            </label>
            <p className="CreateTeamPage__hint">
              {isSoloStyleCompetition(competition)
                ? leaderIsAccount
                  ? 'Your signed-in account will be used for this registration.'
                  : 'Please provide your details. You must use your MIU email (@miuegypt.edu.eg)'
                : leaderIsAccount
                  ? 'Your signed-in account will be used as the team leader.'
                  : account
                  ? 'Choose whether you are the team leader or whether someone else on the team is.'
                  : 'As the team leader, please provide your details. You must use your MIU email (@miuegypt.edu.eg)'}
            </p>

            {account && !isSoloStyleCompetition(competition) && (
              <div className="CreateTeamPage__leaderMode" role="group" aria-label="Who is the team leader?">
                <button
                  type="button"
                  className={`CreateTeamPage__leaderModeBtn ${leaderMode === 'self' ? 'is-active' : ''}`}
                  onClick={() => handleLeaderModeChange('self')}
                  disabled={submitting}
                >
                  Use my account
                </button>
                <button
                  type="button"
                  className={`CreateTeamPage__leaderModeBtn ${leaderMode === 'other' ? 'is-active' : ''}`}
                  onClick={() => handleLeaderModeChange('other')}
                  disabled={submitting}
                >
                  Enter someone else&apos;s details
                </button>
              </div>
            )}

            {leaderIsAccount && (
              <p className="CreateTeamPage__hint CreateTeamPage__hint--account">
                These details come from your account and will be used for the team leader.
              </p>
            )}
            
            <div className="CreateTeamPage__leaderCard">
              <div className="CreateTeamPage__memberFields">
                <div className="CreateTeamPage__fieldWrapper">
                  <input
                    type="text"
                    className={`CreateTeamPage__input ${formErrors.leaderName ? 'error' : ''} ${leaderIsAccount ? 'is-readonly' : ''}`}
                    value={leaderData.name}
                    onChange={(e) => setLeaderData({...leaderData, name: e.target.value})}
                    placeholder="Full Name"
                    disabled={submitting}
                    readOnly={leaderIsAccount}
                  />
                  {formErrors.leaderName && (
                    <span className="CreateTeamPage__fieldError">{formErrors.leaderName}</span>
                  )}
                </div>

                <div className="CreateTeamPage__fieldWrapper">
                  <input
                    type="text"
                    className={`CreateTeamPage__input ${formErrors.leaderUniversityId ? 'error' : ''} ${leaderIsAccount ? 'is-readonly' : ''}`}
                    value={leaderData.university_id}
                    onChange={(e) => setLeaderData({...leaderData, university_id: e.target.value})}
                    placeholder="University ID (e.g., 2023/98765)"
                    disabled={submitting}
                    readOnly={leaderIsAccount}
                  />
                  {formErrors.leaderUniversityId && (
                    <span className="CreateTeamPage__fieldError">{formErrors.leaderUniversityId}</span>
                  )}
                </div>

                <div className="CreateTeamPage__fieldWrapper">
                  <input
                    type="email"
                    className={`CreateTeamPage__input ${formErrors.leaderEmail ? 'error' : ''} ${leaderIsAccount ? 'is-readonly' : ''}`}
                    value={leaderData.email}
                    onChange={(e) => setLeaderData({...leaderData, email: e.target.value})}
                    placeholder="name2398765@miuegypt.edu.eg"
                    disabled={submitting}
                    readOnly={leaderIsAccount}
                  />
                  {formErrors.leaderEmail && (
                    <span className="CreateTeamPage__fieldError">{formErrors.leaderEmail}</span>
                  )}
                </div>

                <div className="CreateTeamPage__fieldWrapper">
                  <input
                    type="tel"
                    className={`CreateTeamPage__input ${formErrors.leaderPhoneNumber ? 'error' : ''}`}
                    value={leaderData.phone_number}
                    onChange={(e) => setLeaderData({ ...leaderData, phone_number: e.target.value })}
                    placeholder="Leader phone (e.g., 01012345678)"
                    autoComplete="tel"
                    disabled={submitting}
                  />
                  {formErrors.leaderPhoneNumber && (
                    <span className="CreateTeamPage__fieldError">{formErrors.leaderPhoneNumber}</span>
                  )}
                </div>
              </div>
            </div>

            {account && !isSoloStyleCompetition(competition) && leaderMode === 'other' && (
              <section className="CreateTeamPage__creatorParticipation" aria-labelledby="creator-participation-title">
                <div className="CreateTeamPage__creatorParticipationIntro">
                  <h3 id="creator-participation-title">Will you join this team?</h3>
                  <p className="CreateTeamPage__hint">
                    You are signed in as this account. Choose whether to join the team as a member or only organize it.
                  </p>
                </div>

                <div className="CreateTeamPage__creatorAccount" aria-label="Your account details">
                  <strong>{account.full_name || 'Your account'}</strong>
                  <span>{account.university_id || 'University ID not set'}</span>
                  <span>{account.email || 'Email not set'}</span>
                </div>

                <div className="CreateTeamPage__creatorChoices" role="group" aria-label="Your team participation">
                  <button
                    type="button"
                    className={`CreateTeamPage__creatorChoice ${creatorJoins ? 'is-selected' : ''}`}
                    aria-pressed={creatorJoins}
                    onClick={() => {
                      setCreatorPhoneNumber(account.phone_number || '');
                      setCreatorJoins(true);
                    }}
                    disabled={submitting || (competition?.max_team_size || 1) < 2}
                  >
                    <strong>Add me as a member</strong>
                    <span>I will be part of this team.</span>
                    <span className="CreateTeamPage__creatorChoiceState">
                      {creatorJoins ? 'Selected' : 'Choose this'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`CreateTeamPage__creatorChoice ${!creatorJoins ? 'is-selected' : ''}`}
                    aria-pressed={!creatorJoins}
                    onClick={() => setCreatorJoins(false)}
                    disabled={submitting}
                  >
                    <strong>Don’t add me</strong>
                    <span>I will organize the team only.</span>
                    <span className="CreateTeamPage__creatorChoiceState">
                      {!creatorJoins ? 'Selected' : 'Choose this'}
                    </span>
                  </button>
                </div>

                {creatorJoins && (
                  <div className="CreateTeamPage__fieldWrapper CreateTeamPage__creatorPhone">
                    <input
                      type="tel"
                      className={`CreateTeamPage__input ${formErrors.creatorPhoneNumber ? 'error' : ''}`}
                      value={creatorPhoneNumber}
                      onChange={(e) => setCreatorPhoneNumber(e.target.value)}
                      placeholder="Your phone (e.g., 01012345678)"
                      autoComplete="tel"
                      disabled={submitting}
                    />
                    {formErrors.creatorPhoneNumber && (
                      <span className="CreateTeamPage__fieldError">{formErrors.creatorPhoneNumber}</span>
                    )}
                  </div>
                )}

                {(competition?.max_team_size || 1) < 2 && (
                  <p className="CreateTeamPage__creatorLimit">
                    This competition allows one person per team, so you can’t join alongside another leader.
                  </p>
                )}
              </section>
            )}
          </div>

          {!isSoloStyleCompetition(competition) && (
            <div className="CreateTeamPage__formGroup">
              <label className="CreateTeamPage__label">
                <FiMail size={18} />
                Invite Team Members
              </label>
              <p className="CreateTeamPage__hint">
                You can invite {maxAdditionalMembers} member{maxAdditionalMembers === 1 ? '' : 's'} to join your team. All members must use their MIU email (@miuegypt.edu.eg)
              </p>

              <div className="CreateTeamPage__membersList">
                {teamMembers.map((member, index) => {
                  // Only show remove button for cards that exceed minimum team size
                  const minMemberCards = Math.max(
                    (competition?.min_team_size || 2) - 1 - (creatorJoins ? 1 : 0),
                    0
                  );
                  const canRemove = index >= minMemberCards;
                  
                  return (
                    <div key={index} className="CreateTeamPage__memberCard">
                      <div className="CreateTeamPage__memberHeader">
                        <h4>Member {index + 1}</h4>
                        {canRemove && (
                          <button
                            type="button"
                            className="CreateTeamPage__removeBtn"
                            onClick={() => removeMemberField(index)}
                            disabled={submitting}
                          >
                            <FiX size={20} />
                          </button>
                        )}
                      </div>
                    
                      <div className="CreateTeamPage__memberFields">
                      <div className="CreateTeamPage__fieldWrapper">
                        <input
                          type="text"
                          className={`CreateTeamPage__input ${formErrors[`name_${index}`] ? 'error' : ''}`}
                          value={member.name}
                          onChange={(e) => updateMember(index, 'name', e.target.value)}
                          placeholder="Full Name"
                          disabled={submitting}
                        />
                        {formErrors[`name_${index}`] && (
                          <span className="CreateTeamPage__fieldError">{formErrors[`name_${index}`]}</span>
                        )}
                      </div>

                      <div className="CreateTeamPage__fieldWrapper">
                        <input
                          type="text"
                          className={`CreateTeamPage__input ${formErrors[`university_id_${index}`] ? 'error' : ''}`}
                          value={member.university_id}
                          onChange={(e) => updateMember(index, 'university_id', e.target.value)}
                        placeholder="University ID (e.g., 2023/98765)"
                          disabled={submitting}
                        />
                        {formErrors[`university_id_${index}`] && (
                          <span className="CreateTeamPage__fieldError">{formErrors[`university_id_${index}`]}</span>
                        )}
                      </div>

                      <div className="CreateTeamPage__fieldWrapper">
                        <input
                          type="email"
                          className={`CreateTeamPage__input ${formErrors[`email_${index}`] ? 'error' : ''}`}
                          value={member.email}
                          onChange={(e) => updateMember(index, 'email', e.target.value)}
                        placeholder="name2398765@miuegypt.edu.eg"
                          disabled={submitting}
                        />
                        {formErrors[`email_${index}`] && (
                          <span className="CreateTeamPage__fieldError">{formErrors[`email_${index}`]}</span>
                        )}
                      </div>

                      <div className="CreateTeamPage__fieldWrapper">
                        <input
                          type="tel"
                          className={`CreateTeamPage__input ${formErrors[`phone_number_${index}`] ? 'error' : ''}`}
                          value={member.phone_number}
                          onChange={(e) => updateMember(index, 'phone_number', e.target.value)}
                          placeholder="Phone (e.g., 01012345678)"
                          autoComplete="tel"
                          disabled={submitting}
                        />
                        {formErrors[`phone_number_${index}`] && (
                          <span className="CreateTeamPage__fieldError">{formErrors[`phone_number_${index}`]}</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
                })}
              </div>

              {teamMembers.length < maxAdditionalMembers && (
                <button
                  type="button"
                  className="CreateTeamPage__addBtn"
                  onClick={addMemberField}
                  disabled={submitting}
                >
                  <FiPlusCircle size={20} />
                  Add Another Member
                </button>
              )}

              {formErrors.teamSize && (
                <span className="CreateTeamPage__fieldError">{formErrors.teamSize}</span>
              )}
              {formErrors.duplicateEmails && (
                <span className="CreateTeamPage__fieldError">{formErrors.duplicateEmails}</span>
              )}
              {formErrors.duplicateIds && (
                <span className="CreateTeamPage__fieldError">{formErrors.duplicateIds}</span>
              )}
            </div>
          )}

          <div className="CreateTeamPage__summary">
            <h3>Team Summary</h3>
            {leaderData.name && leaderData.email ? (
              <p>
                <strong>{leaderData.name}</strong> (Team Leader) - {leaderData.university_id}<br />
                <span className="CreateTeamPage__summaryEmail">{leaderData.email} · {leaderData.phone_number}</span>
              </p>
            ) : (
              <p>
                <strong>You</strong> (Team Leader)
              </p>
            )}
            {!isSoloStyleCompetition(competition) && (creatorJoins || teamMembers.filter(m => m.name.trim() && m.email.trim()).length > 0) && (
              <>
                <p className="CreateTeamPage__summaryLabel">Team Members:</p>
                <ul>
                  {creatorJoins && account && (
                    <li>
                      <strong>{account.full_name || account.email}</strong> ({account.university_id})<br />
                      <span className="CreateTeamPage__summaryEmail">{account.email} · {creatorPhoneNumber} — you</span>
                    </li>
                  )}
                  {teamMembers.filter(m => m.name.trim() && m.email.trim()).map((member, index) => (
                    <li key={index}>
                      <strong>{member.name}</strong> ({member.university_id})<br />
                      <span className="CreateTeamPage__summaryEmail">{member.email} · {member.phone_number}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {!isSoloStyleCompetition(competition) && (
              <p className="CreateTeamPage__totalCount">
                Total: {teamMembers.filter(m => m.name.trim() && m.email.trim()).length + 1 + (creatorJoins ? 1 : 0)} / {competition?.max_team_size} members
              </p>
            )}
          </div>

          <div className="CreateTeamPage__actions">
            <button
              type="button"
              className="CreateTeamPage__cancelBtn"
              onClick={() => navigate(`/competitions/${competitionId}`)}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="CreateTeamPage__submitBtn"
              disabled={submitting}
            >
              {submitting 
                ? (isSoloStyleCompetition(competition) ? 'Registering...' : 'Creating Team...') 
                : (isSoloStyleCompetition(competition) ? 'Register' : 'Create Team')
              }
            </button>
          </div>
        </motion.form>
      </div>
    </section>
  );
};

export default CreateTeam;
