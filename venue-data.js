(function(){
  const venues=[];
  const add=(area,facility,address,capacity,options={})=>venues.push({id:`v${venues.length+1}`,area,facility,address,capacity,verified:options.verified!==false,aliases:options.aliases||[],note:options.note||'',mapQuery:options.mapQuery||`${facility}, ${area}, Nanyang Technological University, Singapore`,source:options.source||'NTU Facilities Booking System',sourceUrl:options.sourceUrl||''});
  const pad=n=>String(n).padStart(2,'0');

  [
    ['LT1','NS3-02-09 (Level 2, near N1)',502,['Von Lee Yong Miang Lecture Theatre']],
    ['TCT-LT','NS4-02-36 (Level 2, opposite Admin Building)',306,['Tan Chin Tuan Lecture Theatre','LT2']],
    ['LT3','NS4-02-32 (Level 2, near TCT-LT)',240],['LT4','NS4-02-34 (Level 2, beside TCT-LT)',240],
    ['LT5','NS2-02-07 (Level 2, near CEE)',240],['LT6','NS2-02-05 (Level 2, beside CEE)',240],
    ['LT7','NS1-02-03 (Level 2, beside CEE)',240],['LT8','NS1-02-01 (Level 2, near TCT-LT)',240],
    ['LT9','NS4-04-39 (Level 4, near SCSE)',122],['LT10','NS4-04-41 (Level 4, near SCSE)',122],
    ['LT11','NS2-04-15 (Level 4, between N1 and CEE)',122],['LT12','NS2-04-13 (Level 4, between N1 and CEE)',122],
    ['LT13','NS2-04-11 (Level 4, between N1 and CEE)',122],['LT14','NS2-04-09 (Level 4, between N1 and CEE)',122],
    ['LT15','NS1-04-07 (Level 4, beside CEE)',122],['LT16','NS1-04-05 (Level 4, near CEE)',122],
    ['LT17','NS1-04-03 (Level 4, near CEE)',122],['LT18','NS1-04-01 (Level 4, near CEE)',122],
    ['LT19','N2-B2A-01 (Basement 2, Block N2)',343],['LT19A','LT19A-01-01 (Level 1, near CEE)',577],
    ['LT1A','LT1A-01-01 (Level 1, opposite McDonald’s)',694],['LT20','N2-B2A-01 (Basement 2, Block N2)',343],
    ['LT2A','LT2A-01-01 (Level 1, near MAE)',602]
  ].forEach(([f,a,c,aliases])=>add('North Spine',f,a,c,{aliases}));
  [...Array(9)].map((_,i)=>i+1).concat([...Array(9)].map((_,i)=>i+15),[29,30,31,32,33,34,35,36,37]).flat().forEach(n=>{
    const room=n<=9?79+n-1:n<=23?93+n-15:22+n-29;
    add('North Spine',`TR+${n}`,`NS${n<=23?'4':'2'}-05-${room}`,36);
  });
  add('North Spine','TRX43','N2-B2A-05 (Basement 2, Block N2)',36,{aliases:['TR+43']});
  add('North Spine','TRX44','N2-B2A-06 (Basement 2, Block N2)',36,{aliases:['TR+44']});
  add('WKWSCI','LF-LT','WKWSCI-01-LT1, 31 Nanyang Link',219,{aliases:['CS-LT1','Lee Foundation Lecture Theatre'],mapQuery:'Wee Kim Wee School of Communication and Information, 31 Nanyang Link, Singapore 637718',source:'NTU Facilities Booking System',sourceUrl:'https://wis.ntu.edu.sg/pls/webexe88/FBSDOCU.FBSLOCATN'});
  add('WKWSCI','CS-TR+7','CS-02-18, WKWSCI',30,{aliases:['CS TR+7'],mapQuery:'Wee Kim Wee School of Communication and Information, 31 Nanyang Link, Singapore 637718',source:'NTU Facilities Booking System',sourceUrl:'https://wis.ntu.edu.sg/pls/webexe88/FBSDOCU.FBSLOCATN'});
  add('WKWSCI','CS-TR+8','CS-02-21, WKWSCI',36,{aliases:['CS TR+8'],mapQuery:'Wee Kim Wee School of Communication and Information, 31 Nanyang Link, Singapore 637718',source:'NTU Facilities Booking System',sourceUrl:'https://wis.ntu.edu.sg/pls/webexe88/FBSDOCU.FBSLOCATN'});
  add('WKWSCI','CS-TR+9','CS-03-31, WKWSCI',24,{aliases:['CS TR+9'],mapQuery:'Wee Kim Wee School of Communication and Information, 31 Nanyang Link, Singapore 637718',source:'NTU Facilities Booking System',sourceUrl:'https://wis.ntu.edu.sg/pls/webexe88/FBSDOCU.FBSLOCATN'});
  add('WKWSCI','MEDIA C-L','WKWSCI, 31 Nanyang Link (exact room not published)',null,{aliases:['MEDIA CL','Media Collaboration Lab'],verified:false,note:'The current NTU WISH timetable identifies this venue as MEDIA C-L. NTU confirms the WKWSCI building address, but an exact room record was not found in the public facilities list. Check the WKWSCI directory on arrival.',mapQuery:'Wee Kim Wee School of Communication and Information, 31 Nanyang Link, Singapore 637718',source:'NTU WISH timetable and WKWSCI contact page; exact room pending verification',sourceUrl:'https://www.ntu.edu.sg/wkwsci/about-us/contact-us'});

  [
    ['LHS-LT','LHS-01-04, The Hive',111,['LHS LT']],['LT22','SS2-B2-07 (Basement 2, near LKC-LT)',350],
    ['LT23','SS2-B2-05 (Basement 2, near LKC-LT)',350],['LT24','SS1-B2-03 (Basement 2, beside S2)',350],
    ['LT25','SS1-B2-01 (Basement 2, beside S1)',350],['LT26','SS4-B2-33 (Basement 2, beside S4)',406],
    ['LT27','SS4-B2-31 (Basement 2, beside S3)',406],['LT28','SS2-B1-17 (Basement 1, near S2)',254],
    ['LT29','SS2-B1-16 (Basement 1, beside S2)',254],['LKC-LT','SS3-B2-10 (Basement 2, above Canteen B)',1010,['LKC LT','Lee Kong Chian Lecture Theatre']]
  ].forEach(([f,a,c,aliases])=>add('South Spine',f,a,c,{aliases,mapQuery:f==='LKC-LT'?'Lee Kong Chian Lecture Theatre, NTU, Singapore':undefined}));
  const southRooms={61:'SS1-B1-07',62:'SS1-B1-06',63:'SS1-B1-05',64:'SS1-B1-04',65:'SS1-B1-03',66:'SS1-B1-02',67:'SS1-B1-01',68:'SS1-B1-14',69:'SS1-B1-13',77:'SS4-B1-34',78:'SS4-B1-33',79:'SS4-B1-32',80:'SS4-B1-31',87:'SS4-B1-30',88:'SS2-01-09',89:'SS2-01-10',90:'SS2-01-11',91:'SS2-01-12',92:'SS2-01-13',93:'SS2-01-14',94:'SS2-01-15',95:'SS2-01-16',96:'SS2-01-17',106:'SS4-01-40',107:'SS4-01-39',108:'SS4-01-38',109:'SS4-01-37',110:'SS4-01-36',111:'SS4-01-35',112:'SS4-01-34',113:'SS4-01-33',114:'SS4-01-32',151:'S4-B2C-36',152:'S4-B2C-38',153:'S4-B2C-39',154:'S4-B2C-41',159:'S4-B2C-46',160:'S4-B2C-48',165:'S4-B2C-53',166:'S4-B2C-55'};
  Object.entries(southRooms).forEach(([n,a])=>add('South Spine',`TR+${n}`,a,[151,152,153,154,159,160,165,166,87].includes(+n)?30:36));
  add('South Spine','TR102','SS1-01-02',75,{aliases:['TR+102']});add('South Spine','TR103','SS1-01-01',75,{aliases:['TR+103']});

  for(let n=1;n<=56;n++){
    let address;if(n===1)address='LHS-B5-03';else if(n<=12)address=`LHS-B4-${pad(n-1)}`;else if(n<=23)address=`LHS-B3-${pad(n-12)}`;else if(n<=34)address=`LHS-B2-${pad(n-23)}`;else if(n<=45)address=`LHS-B1-${pad(n-34)}`;else if(n===46)address='LHS-01-05';else if(n<=54)address=`LHS-02-${pad(n-46)}`;else address=`LHS-03-${pad(n-54)}`;
    add('The Hive',`LHS-TR+${n}`,`${address}, The Hive`,[12,23].includes(n)?24:[47,49,52,53,56].includes(n)?60:[4,7,24,27,28,29,30,31,32,33,35,36,37,38,39,40,41,42,43,44,48,50,51,55].includes(n)?36:30,{aliases:[`Tutorial Room +${n} The Hive`,`TR+${n} The Hive`],mapQuery:'The Hive, Nanyang Technological University, Singapore'});
  }
  for(let n=1;n<=56;n++){
    const address=n<=12?`LHN-B2-${pad(n)}`:n<=34?`LHN-L1-${pad(n-12)}`:`LHN-L2-${pad(n-34)}`;
    add('The Arc',`LHN-TR+${pad(n)}`,address,[4,30,52].includes(n)?60:[12].includes(n)?66:[14,15,36,37].includes(n)?72:[22,23,24,25,26,27,28,29,32,33,34,44,45,46,47,48,49,50,51,54,55,56].includes(n)?30:36,{aliases:[`LHN-TR+${n}`,`Tutorial Room +${n} The Arc`,`TR+${n} The Arc`],mapQuery:'The Arc, Nanyang Technological University, Singapore'});
  }
  add('The Arc','LHN-LT','LHN-B1-15',108,{aliases:['The Arc Lecture Theatre'],mapQuery:'The Arc, Nanyang Technological University, Singapore'});

  const absLT={1:'ABS-01-LT1',2:'ABS-02-LT2',3:'ABS-02-LT3',4:'ABS-02-LT4',6:'ABS-02-LT6',7:'ABS-03-LT7',8:'ABS-03-LT8',9:'ABS-03-LT9',10:'ABS-03-LT10'};
  Object.entries(absLT).forEach(([n,a])=>add('NBS',`ABS LT${n}`,a,[6,10].includes(+n)?120:80,{aliases:[`ABS-LT${n}`,`LT${n} Gaia`],mapQuery:'Gaia, Nanyang Technological University, Singapore'}));
  for(let n=1;n<=8;n++)add('NBS',`S4-CL${n}`,`S4-B1${n<=4?'B':'C'}-${[22,23,24,25,38,39,40,41][n-1]}`,25,{aliases:[`Communication Lab ${n}`],mapQuery:'Nanyang Business School, NTU, Singapore'});

  add('SCSE','HWLAB2','Block N4, Level 1 - follow current SCSE directory signs',null,{aliases:['Hardware Lab 2'],verified:false,note:'General building and level are known, but the exact official room code still needs verification.',mapQuery:'School of Computer Science and Engineering, NTU, Singapore',source:'NTU campus directory; exact room pending verification'});
  add('CCEB','BIE LAB','CCEB at Nanyang Drive, Blocks N1.2/N1.3 (exact lab not published)',null,{aliases:['BIOENGINEERING LAB'],verified:false,note:'The current NTU WISH timetable uses the general venue label BIE LAB. NTU confirms that Chemical Engineering and Biotechnology facilities are in Blocks N1.2 and N1.3, but the exact teaching lab was not identified in the public room list. Check your course notice and the CCEB directory before class.',mapQuery:'School of Chemistry Chemical Engineering and Biotechnology Nanyang Drive, 62 Nanyang Drive, Singapore 637459',source:'NTU WISH timetable and CCEB facilities page; exact lab pending verification',sourceUrl:'https://www.ntu.edu.sg/cceb/research/facilities-and-services/'});
  add('South Spine','S2-B5C-07','S2-B5C-07, South Spine',null,{aliases:['S2 B5C 07'],mapQuery:'South Spine, Nanyang Technological University, Singapore',source:'NTU WISH class schedule and EEE facility listing',sourceUrl:'https://wis.ntu.edu.sg/webexe/owa/FYP_EEE_STUDENT.show_project?p_proj_id=94398'});
  add('Research Techno Plaza','RTP 02-11B','Research Techno Plaza, Level 2, Room 11B',null,{aliases:['RTP02-11B','RTP-02-11B'],verified:false,note:'The official NTU directions confirm the Research Techno Plaza building, but the exact Room 11B entrance still needs an on-site photo or current directory confirmation.',mapQuery:'Research Techno Plaza, Nanyang Technological University, Singapore',source:'NTU Research Techno Plaza directions; exact room pending verification',sourceUrl:'https://www.ntu.edu.sg/ortds/contact-us/directions'});
  add('Online','ONLINE','Online class - no campus room',null,{aliases:['VIRTUAL'],mapQuery:'',source:'Timetable venue'});

  window.NTU_VENUES=venues;
})();
