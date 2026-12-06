set search_path = public, extensions;
-- Exports the seed as JSON for the web app's mock mode (packages/shared/src/mock-data.json).
-- Times are stored as hour offsets from "now" so the mock data never goes stale.
select jsonb_pretty(jsonb_build_object(
 'metros', (select jsonb_agg(jsonb_build_object('id',id,'name',name,'region',region,'country',country,'center',jsonb_build_object('lat',st_y(center::geometry),'lng',st_x(center::geometry)),'radiusKm',radius_km) order by id) from cv.metros),
 'campuses', (select jsonb_agg(jsonb_build_object('id',id,'name',name,'metroId',metro_id,'center',jsonb_build_object('lat',st_y(center::geometry),'lng',st_x(center::geometry)),'emailDomain',email_domain) order by id) from cv.campuses),
 'topics', (select jsonb_agg(jsonb_build_object('id',id,'label',label,'parentId',parent_id,'stages',stages) order by id) from cv.topics),
 'lenses', (select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'label',label,'description',description,'activeMonths',active_months,'relatedTopics',related_topics) order by id) from cv.lenses),
 'interests', (select jsonb_agg(jsonb_build_object('id',id,'label',label,'category',category) order by id) from cv.interests),
 'sources', (select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'name',name,'url',url,'metroId',metro_id,'campusId',campus_id,'topics',topics,'lensIds',lens_ids,'trust',trust,'isDefault',is_default)) from cv.sources),
 'events', (select jsonb_agg(jsonb_build_object('id',id,'title',title,'description',description,'kind',kind,
     'startsInH',round(extract(epoch from starts_at-now())/3600),'durationH',case when ends_at is null then null else round(extract(epoch from ends_at-starts_at)/3600) end,
     'metroId',metro_id,'campusId',campus_id,'venueName',venue_name,'point',case when point is null then null else jsonb_build_object('lat',st_y(point::geometry),'lng',st_x(point::geometry)) end,
     'precision',precision,'transitMinutesFromCampus',transit_minutes_from_campus,'costUsd',cost_usd,'topics',topics,'lensIds',lens_ids,'stages',stages,'sourceId',source_id,'hostId',host_id,'url',url,'audience',audience,'rsvpCount',rsvp_count)) from cv.events),
 'feed', (select jsonb_agg(jsonb_build_object('id',f.id,'kind',f.kind,'title',f.title,'body',f.body,'url',f.url,'authorId',f.author_id,'authorName',p.display_name,'sourceId',f.source_id,'sourceName',s.name,'eventId',f.event_id,
     'metroId',f.metro_id,'campusId',f.campus_id,'point',case when f.point is null then null else jsonb_build_object('lat',st_y(f.point::geometry),'lng',st_x(f.point::geometry)) end,
     'topics',f.topics,'lensIds',f.lens_ids,'stages',f.stages,'audience',f.audience,'evergreen',f.evergreen,'trust',f.trust,'saves',f.saves,'replies',f.replies,'ageH',round(extract(epoch from now()-f.published_at)/3600)))
   from cv.feed_items f left join cv.profiles p on p.id=f.author_id left join cv.sources s on s.id=f.source_id),
 'members', (select jsonb_agg(jsonb_build_object('id',p.id,'displayName',display_name,'lifeStage',life_stage,'campusId',campus_id,'metroId',metro_id,'homeCountry',home_country,'program',program,'languages',languages,'bio',bio,
     'point',case when home_point is null then null else jsonb_build_object('lat',st_y(home_point::geometry),'lng',st_x(home_point::geometry)) end,'verifiedCampus',verified_campus,'trust',trust_score,
     'interests',(select jsonb_agg(jsonb_build_object('id',interest_id,'level',level,'visibility',visibility)) from cv.user_interests where user_id=p.id),
     'lenses',(select jsonb_agg(jsonb_build_object('lensId',lens_id,'visibility',visibility,'useForFeed',use_for_feed,'useForMatching',use_for_matching,'weight',weight)) from cv.user_lenses where user_id=p.id),
     'prefs',(select jsonb_build_object('topics',topics,'mutedTopics',muted_topics,'radiusKm',radius_km,'feedSort',feed_sort,'podSizePref',pod_size_pref,'introStyle',intro_style) from cv.preferences where user_id=p.id)) order by p.id) from cv.profiles p),
 'pods', (select jsonb_agg(jsonb_build_object('id',id,'name',name,'anchorInterest',anchor_interest,'anchorEventId',anchor_event,'metroId',metro_id,'campusId',campus_id,'maxSize',max_size,'open',open,'memberCount',(select count(*) from cv.pod_members m where m.pod_id=pods.id))) from cv.pods)
));
