# 由 run.sh 呼叫：每一項在交易裡以某個角色執行後回滾
P="psql -d ${TEST_DB:-perm_test} -qAt"
declare -A U=([lo]=0a [la]=0b [ls]=0c [co]=0d [ca]=0e [cs]=0f [c2]=10 [fan]=11 [pa]=12)
pass=0; fail=0
t() { # who expect(ok|fail|value) sql [desc]
  local who=$1 exp=$2 sql=$3
  local id="00000000-0000-0000-0000-0000000000${U[$who]}"
  out=$($P -v ON_ERROR_STOP=1 -c "begin; set local role authenticated; select set_config('request.jwt.claim.sub','$id',true); $sql; rollback;" 2>&1)
  err=$(echo "$out" | grep -c ERROR); [[ $err == 0 ]] && out=$(echo "$out" | tail -1)
  if [[ $exp == ok && $err == 0 ]] || [[ $exp == fail && $err != 0 ]] || [[ $exp != ok && $exp != fail && "$out" == "$exp" ]]; then pass=$((pass+1)); else fail=$((fail+1)); echo "FAIL [$who expect $exp] $sql => $out"; fi
}
G1=60000000-0000-0000-0000-000000000001; G2=60000000-0000-0000-0000-000000000002
L=10000000-0000-0000-0000-000000000001; C1=20000000-0000-0000-0000-000000000001; T1=30000000-0000-0000-0000-000000000001; T3=30000000-0000-0000-0000-000000000003
# private league visibility
t fan 0 "select count(*) from leagues"
t ls 1 "select count(*) from leagues"
t cs 3 "select count(*) from games"
# deletes: team with league record
t co fail "delete from teams where id='$T1'"
t pa fail "delete from teams where id='$T1'"
t ca 0 "with d as (delete from teams where id='$T3' returning 1) select count(*) from d"
t co 1 "with d as (delete from teams where id='$T3' returning 1) select count(*) from d"
t co fail "delete from clubs where id='$C1'"
t co fail "delete from players where id='40000000-0000-0000-0000-000000000001'"
t co 1 "with d as (delete from players where id='40000000-0000-0000-0000-000000000002' returning 1) select count(*) from d"
t ca 0 "with d as (delete from players where id='40000000-0000-0000-0000-000000000002' returning 1) select count(*) from d"
# archive
t co ok "update teams set archived_at=now() where id='$T1'"
t ca fail "update teams set archived_at=now() where id='$T1'"
t ca 1 "with u as (update teams set name='X' where id='$T1' returning 1) select count(*) from u"
t co 2 "update clubs set archived_at=now() where id='$C1'; select count(*) from teams where archived_at is not null or id in (select id from players where archived_at is not null)"
t co 2 "update clubs set archived_at=now() where id='$C1'; update clubs set archived_at=null where id='$C1'; select count(*) from players where archived_at is null"
t ca fail "update clubs set archived_at=now() where id='$C1'"
# games
t lo 0 "with d as (delete from games where id='$G1' returning 1) select count(*) from d"
t lo 1 "with d as (delete from games where id='$G2' returning 1) select count(*) from d"
t la 0 "with d as (delete from games where id='$G2' returning 1) select count(*) from d"
t la 1 "with u as (update games set status='cancelled' where id='$G2' returning 1) select count(*) from u"
t ls 0 "with u as (update games set status='cancelled' where id='$G2' returning 1) select count(*) from u"
t ls ok "select start_game('$G2')"
t cs ok "select start_game('$G2')"
t fan fail "select start_game('$G2')"
t cs ok "select start_game('$G2'); select update_live('$G2',1,2,'{}')"
t cs ok "insert into game_lineups (game_id, side, player_id) values ('$G2','home','40000000-0000-0000-0000-000000000002')"
# league delete still works by owner, not admin
t la 0 "with d as (delete from leagues where id='$L' returning 1) select count(*) from d"
t lo 1 "with d as (delete from leagues where id='$L' returning 1) select count(*) from d"
t la 0 "with d as (delete from competitions returning 1) select count(*) from d"
t la 0 "with d as (delete from league_clubs returning 1) select count(*) from d"
t lo 2 "with d as (delete from league_clubs returning 1) select count(*) from d"
t ca 0 "with d as (delete from league_clubs returning 1) select count(*) from d"
t la 1 "with u as (update league_clubs set status='removed' where club_id='$C1' returning 1) select count(*) from u"
# multi org
t lo ok "insert into leagues (owner_id, name) values (auth.uid(), 'L2')"
t co ok "insert into clubs (owner_id, name) values (auth.uid(), 'C3')"
# members
t lo ok "select set_org_member('league','$L','fan@x.com','scorer')"
t la fail "select set_org_member('league','$L','fan@x.com','scorer')"
t lo fail "select set_org_member('league','$L','nobody@x.com','scorer')"
t lo 3 "select count(*) from org_members('league','$L')"
t la fail "select count(*) from org_members('league','$L')"
t ls 1 "select count(*) from league_admins"
t lo ok "select transfer_ownership('league','$L','00000000-0000-0000-0000-00000000000b'); select 1"
t lo admin "select transfer_ownership('league','$L','00000000-0000-0000-0000-00000000000b'); select private.league_role('$L')"
t la fail "select transfer_ownership('league','$L','00000000-0000-0000-0000-00000000000c')"
t la fail "update leagues set owner_id=auth.uid() where id='$L'"
t pa ok "select transfer_ownership('club','$C1','00000000-0000-0000-0000-00000000000e')"
# suspension
t fan fail "update profiles set suspended_at=now() where id=auth.uid()"
t pa ok "update profiles set suspended_at=now() where id='00000000-0000-0000-0000-00000000000e'"
t ca 0 "update profiles set display_name='x' where id=auth.uid(); select 0"
$P -c "update profiles set suspended_at=now() where id='00000000-0000-0000-0000-00000000000e'"
t ca 0 "with u as (update teams set name='Y' where id='$T1' returning 1) select count(*) from u"
t ca fail "insert into clubs (owner_id, name) values (auth.uid(), 'C9')"
$P -c "update profiles set suspended_at=null"
t ca 1 "with u as (update teams set name='Y' where id='$T1' returning 1) select count(*) from u"
# 草野球：客串球員、外部對手、每個俱樂部一個球員檔案、打序人數
P1=40000000-0000-0000-0000-000000000001; P2=40000000-0000-0000-0000-000000000002; CP=50000000-0000-0000-0000-000000000001; TX=30000000-0000-0000-0000-0000000000ee
t cs ok "select add_game_guest('$G2','home','Guest A','7')"
t c2 ok "select add_game_guest('$G2','away','Guest B')"
t fan fail "select add_game_guest('$G2','home','Guest A')"
t cs fail "select add_game_guest('$G2','home','  ')"
t lo fail "select add_game_guest('$G1','home','Late')"
t cs 1 "select add_game_guest('$G2','home','Guest A'); select count(*) from players where guest_game_id='$G2' and guest_team_id='$T1'"
t cs 1 "select start_game('$G2'); insert into game_lineups (game_id, side, player_id, batting_order) values ('$G2','home','$P1',1); select add_game_guest('$G2','home','Late'); select count(*) from game_lineups where game_id='$G2' and not is_starter"
t cs ok "select start_game('$G2'); insert into game_lineups (game_id, side, player_id, batting_order) values ('$G2','home','$P2',12)"
t lo 0 "select add_game_guest('$G2','home','Guest A'); delete from games where id='$G2'; select count(*) from players where guest_game_id is not null"
t co fail "insert into teams (id, club_id, name, is_external) values ('$TX','$C1','Ext',true); insert into competition_entries (competition_id, team_id) values ('$CP','$TX')"
t co ok "insert into teams (id, club_id, name) values ('$TX','$C1','Own'); insert into competition_entries (competition_id, team_id) values ('$CP','$TX')"
t co ok "update players set user_id='00000000-0000-0000-0000-000000000011' where id='$P1'"
t co fail "update players set user_id='00000000-0000-0000-0000-000000000011' where id in ('$P1','$P2')"
$P -c "update players set user_id='00000000-0000-0000-0000-000000000011' where id='$P1'"
t c2 ok "insert into players (club_id, first_name, last_name, user_id) values ('20000000-0000-0000-0000-000000000002','F','Two','00000000-0000-0000-0000-000000000011')"
t c2 fail "insert into players (club_id, first_name, last_name, user_id) values ('20000000-0000-0000-0000-000000000002','F','Two','00000000-0000-0000-0000-000000000011'),('20000000-0000-0000-0000-000000000002','F','Three','00000000-0000-0000-0000-000000000011')"
$P -c "update players set user_id=null where id='$P1'"
echo "pass=$pass fail=$fail"
[[ $fail == 0 ]]
