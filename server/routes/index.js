import { Router } from 'express';
import * as auth from '../controllers/auth.controller.js';
import * as block from '../controllers/block.controller.js';
import * as chat from '../controllers/chat.controller.js';
import * as expense from '../controllers/expense.controller.js';
import * as listing from '../controllers/listing.controller.js';
import * as notification from '../controllers/notification.controller.js';
import * as review from '../controllers/review.controller.js';
import * as roommate from '../controllers/roommate.controller.js';
import * as safety from '../controllers/safety.controller.js';
import * as site from '../controllers/site.controller.js';
import * as student from '../controllers/student.controller.js';
import * as tools from '../controllers/tools.controller.js';
import * as visit from '../controllers/visit.controller.js';
import { requireAuth, requireRole, requireVerifiedEmail } from '../middleware/auth.js';
import * as limit from '../middleware/rateLimit.js';
import { chatImage, identityDocument, listingMedia, profilePhoto } from '../middleware/upload.js';
import { body, search } from '../middleware/validate.js';
import * as schemas from '../utils/schemas.js';
import { admin } from './admin.js';

export const api = Router();
const studentOnly = [requireAuth, requireRole('student')];

/* Public */
api.get('/site/home', site.home);
api.get('/site/options', site.options);
api.post('/site/contact', limit.contactLimit, body(schemas.contact), site.contact);

/* Authentication */
const a = Router();
a.post('/register', limit.registerLimit, body(schemas.register), auth.register);
a.post('/login', limit.loginNetworkLimit, limit.loginLimit, body(schemas.login), auth.login);
a.post('/refresh', auth.refresh);
a.post('/logout', auth.logout);
a.post('/send-otp', requireAuth, limit.otpLimit, auth.sendCode);
a.post(['/verify-email', '/verify-otp'], requireAuth, body(schemas.otp), auth.verifyEmail);
a.post('/forgot-password', limit.emailLimit, body(schemas.forgotPassword), auth.forgotPassword);
a.post('/reset-password', limit.loginNetworkLimit, body(schemas.resetPassword), auth.resetPassword);
api.use('/auth', a);

/* Students */
const s = Router().use(studentOnly);
s.get('/profile', student.getProfile);
s.put('/profile', body(schemas.profile), student.updateProfile);
s.put('/profile/photo', profilePhoto, student.updatePhoto);
s.put('/password', limit.passwordLimit, body(schemas.changePassword), student.changePassword);
s.post('/deactivate', limit.passwordLimit, body(schemas.confirmPassword), student.deactivate);
s.delete('/account', limit.passwordLimit, body(schemas.confirmPassword), student.deleteAccount);
s.get('/blocks', block.list);
s.post('/blocks', body(schemas.block), block.add);
s.delete('/blocks/:id', block.remove);
s.get('/:id', student.getStudent);
api.use('/students', s);

/* Listings */
const l = Router().use(studentOnly);
l.get('/', search(schemas.listingSearch), listing.search);
l.get('/mine', listing.mine);
l.get('/recent', tools.recent);
l.delete('/recent', tools.clearRecent);
l.get('/compare', search(schemas.compareRooms), tools.compare);
l.get('/:id', listing.get);
l.post('/', requireVerifiedEmail, listingMedia, listing.create);
l.put('/:id', requireVerifiedEmail, listingMedia, listing.update);
l.patch('/:id/status', body(schemas.listingStatus), listing.setStatus);
l.delete('/:id', listing.remove);
api.use('/listings', l);

/* Favorites */
const f = Router().use(studentOnly);
f.get('/lists', tools.lists);
f.post('/lists', body(schemas.listName), tools.addList);
f.put('/lists/:id', body(schemas.listName), tools.renameList);
f.delete('/lists/:id', tools.removeList);
f.patch('/:id', body(schemas.moveToList), tools.moveRoom);
f.get('/', listing.favorites);
f.post('/', body(schemas.favorite), listing.addFavorite);
f.delete('/:id', listing.removeFavorite);
api.use('/favorites', f);

/* Roommates */
const r = Router().use(studentOnly);
r.get('/preferences', roommate.getPreferences);
r.put('/preferences', body(schemas.roommatePreferences), roommate.savePreferences);
r.get('/recommendations', search(schemas.pageOnly), roommate.recommendations);
r.get('/requests', roommate.listRequests);
r.post('/requests', requireVerifiedEmail, limit.requestLimit, body(schemas.roommateRequest), roommate.sendRequest);
r.patch('/requests/:id', body(schemas.roommateAnswer), roommate.answerRequest);
api.use('/roommates', r);

/* Interest and visit requests */
const v = Router().use(studentOnly);
v.get('/', visit.list);
v.post('/', requireVerifiedEmail, limit.requestLimit, body(schemas.visitRequest), visit.create);
v.patch('/:id', body(schemas.visitChange), visit.change);
api.use('/visits', v);

/* Chat */
const c = Router().use(studentOnly);
c.get('/conversations', chat.conversations);
c.post('/conversations', requireVerifiedEmail, limit.requestLimit, body(schemas.openChat), chat.open);
c.post('/messages', limit.messageLimit, chatImage, body(schemas.message), chat.send);
c.get('/images/:messageId', chat.image);
c.get('/:id/messages', chat.messages);
c.patch('/:id/read', chat.markRead);
api.use('/chat', c);

/* Reports, verification and reviews */
api.post('/reports', studentOnly, limit.requestLimit, body(schemas.report), safety.report);
const k = Router().use(studentOnly);
k.get('/', safety.status);
k.post('/college-email', limit.otpLimit, body(schemas.collegeEmail), safety.sendCollegeCode);
k.post('/college-email/confirm', body(schemas.otp), safety.verifyCollegeEmail);
k.post('/mobile', limit.otpLimit, body(schemas.phoneToken), safety.verifyMobile);
k.post('/', requireVerifiedEmail, limit.requestLimit, identityDocument, body(schemas.checkRequest), safety.requestCheck);
api.use('/verification', k);
const w = Router().use(studentOnly);
w.get('/', search(schemas.reviewSubject), review.list);
w.get('/mine', review.mine);
w.post('/', requireVerifiedEmail, limit.requestLimit, body(schemas.review), review.create);
w.delete('/:id', review.remove);
api.use('/reviews', w);

/* Expenses */
const e = Router().use(studentOnly);
e.get('/', search(schemas.expenseSearch), expense.list);
e.post('/', limit.messageLimit, body(schemas.expense), expense.create);
e.post('/settle', body(schemas.settleUp), expense.settle);
e.put('/:id', limit.messageLimit, body(schemas.expense), expense.update);
e.delete('/:id', expense.remove);
e.patch('/:id/paid', limit.messageLimit, body(schemas.sharePaid), expense.setPaid);
api.use('/expenses', e);

/* Budget, checklist and community */
const t = Router().use(studentOnly);
t.get('/budget', tools.budget);
t.put('/budget', body(schemas.budget), tools.saveBudget);
t.get('/checklist', tools.checklist);
t.post('/checklist/start', tools.startChecklist);
t.post('/checklist', body(schemas.checklistItem), tools.addItem);
t.patch('/checklist/:id', body(schemas.tick), tools.tickItem);
t.delete('/checklist/:id', tools.removeItem);
t.get('/community', search(schemas.communitySearch), tools.posts);
t.post('/community', requireVerifiedEmail, limit.requestLimit, body(schemas.communityPost), tools.addPost);
t.get('/community/:id', tools.post);
t.post('/community/:id', requireVerifiedEmail, limit.messageLimit, body(schemas.communityReply), tools.reply);
t.delete('/community/:id', tools.removePost);
api.use('/tools', t);

/* Notifications */
const n = Router().use(studentOnly);
n.get('/', search(schemas.pageOnly), notification.list);
n.get('/summary', notification.summary);
n.patch('/read-all', notification.readAll);
n.put('/settings', body(schemas.notificationSettings), notification.settings);
n.patch('/:id/read', notification.read);
n.delete('/:id', notification.remove);
api.use('/notifications', n);

api.use('/admin', admin);
