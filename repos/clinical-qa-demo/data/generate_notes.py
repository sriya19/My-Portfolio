"""Write the made-up clinical notes and the question set used by the demo.

Every patient, name, date, value and event in this file is invented. Nothing is
copied or adapted from a real record or from any clinical dataset.
The notes are for testing a retrieval system. They are not medical guidance.

Usage:
    python data/generate_notes.py          # writes data/notes.json and data/questions.json
"""
from __future__ import annotations

import json
import random
from pathlib import Path

PATIENTS = [
    dict(
        id="P01", name="Maren Castellane", age=58, sex="woman", admit="2025-02-03", discharge="2025-02-07",
        complaint="four days of cough, fever and shortness of breath",
        hpi=["She reports a cough with yellow sputum that started after a cold.",
             "She felt chills at home and became winded climbing one flight of stairs."],
        pmh=["high blood pressure", "seasonal allergies"], home_meds=["lisinopril 10 mg daily"],
        allergy=("sulfa drugs", "hives"), smoking="She has never smoked.",
        vitals=dict(temp="38.6 C", hr=104, bp="128/76", rr=22, spo2=91),
        exam="Crackles are heard over the right lower lung field.",
        labs=[("white blood cell count", "15.2 thousand per microliter"), ("lactate", "1.4 mmol/L")],
        imaging=("Chest X-ray", "a right lower lobe consolidation"),
        dx="community-acquired pneumonia", treatment=("ceftriaxone and azithromycin", "by IV"),
        oxygen="2 liters of oxygen by nasal cannula",
        day2=["Fever came down overnight and she is breathing more comfortably.",
              "Oxygen was weaned to 1 liter and she is eating breakfast."],
        day2_lab=("white blood cell count", "11.8 thousand per microliter"),
        team=("respiratory therapy", ["Taught the patient to use an incentive spirometer ten times an hour while awake.",
                                      "She walked 60 meters in the hallway and kept her oxygen level above 93% on room air."]),
        course="She improved on IV antibiotics and was switched to tablets on the third day.",
        discharge_meds=["amoxicillin-clavulanate 875 mg twice daily for five more days", "lisinopril 10 mg daily"],
        followup=("her primary care doctor", "one week"), advice="Return if fever comes back or breathing gets worse.",
    ),
    dict(
        id="P02", name="Desmond Arkwright", age=72, sex="man", admit="2025-02-10", discharge="2025-02-15",
        complaint="a week of swollen legs and trouble breathing when lying flat",
        hpi=["He has been sleeping on three pillows and woke twice last night gasping for air.",
             "He admits he ran out of his water pill ten days ago and has gained about four kilograms."],
        pmh=["heart failure with reduced ejection fraction", "type 2 diabetes", "a heart attack in 2019"],
        home_meds=["furosemide 40 mg daily", "metoprolol succinate 50 mg daily", "metformin 1000 mg twice daily"],
        allergy=None, smoking="He quit smoking fifteen years ago.",
        vitals=dict(temp="36.8 C", hr=96, bp="148/88", rr=24, spo2=89),
        exam="There is pitting edema to both knees and the neck veins are distended.",
        labs=[("BNP", "1,840 pg/mL"), ("creatinine", "1.3 mg/dL"), ("potassium", "4.1 mmol/L")],
        imaging=("Chest X-ray", "an enlarged heart with fluid in both lung bases"),
        dx="an acute exacerbation of heart failure", treatment=("furosemide 80 mg", "by IV twice daily"),
        oxygen="3 liters of oxygen by nasal cannula",
        day2=["He passed 2.6 liters of urine in the first 24 hours and his weight is down 1.8 kilograms.",
              "He can now lie at 30 degrees without getting short of breath."],
        day2_lab=("creatinine", "1.4 mg/dL"),
        team=("cardiology", ["An echocardiogram shows an ejection fraction of 30%, unchanged from last year.",
                             "Cardiology recommends starting spironolactone 25 mg daily before he goes home."]),
        course="He lost 5.2 kilograms of fluid over five days and was moved back to tablets on day four.",
        discharge_meds=["furosemide 60 mg daily", "metoprolol succinate 50 mg daily", "spironolactone 25 mg daily", "metformin 1000 mg twice daily"],
        followup=("the heart failure clinic", "five days"), advice="Weigh yourself every morning and call if you gain more than one kilogram in a day.",
    ),
    dict(
        id="P03", name="Ilias Vantongeren", age=24, sex="man", admit="2025-02-18", discharge="2025-02-20",
        complaint="a day of belly pain that moved to the lower right side",
        hpi=["The pain began around the navel yesterday evening and settled in the right lower abdomen by morning.",
             "He vomited twice and has had no appetite since last night."],
        pmh=["no long-term conditions"], home_meds=["no regular medication"],
        allergy=("latex", "a skin rash"), smoking="He does not smoke.",
        vitals=dict(temp="38.1 C", hr=98, bp="118/72", rr=16, spo2=99),
        exam="The right lower abdomen is tender with guarding and rebound.",
        labs=[("white blood cell count", "14.1 thousand per microliter"), ("C-reactive protein", "62 mg/L")],
        imaging=("CT scan of the abdomen", "an inflamed appendix 11 millimeters wide with no perforation"),
        dx="acute appendicitis", treatment=("cefoxitin", "by IV before surgery"),
        oxygen=None,
        day2=["He had a laparoscopic appendectomy last night with no complications and about 20 milliliters of blood loss.",
              "This morning he is drinking clear fluids and his pain is 3 out of 10."],
        day2_lab=("white blood cell count", "10.3 thousand per microliter"),
        team=("nursing", ["The three small incisions are clean and dry with no redness.",
                          "He walked to the bathroom on his own four hours after surgery."]),
        course="He recovered quickly after surgery and was eating a normal diet by the next afternoon.",
        discharge_meds=["acetaminophen 1000 mg every six hours as needed", "ibuprofen 400 mg every eight hours as needed"],
        followup=("the surgery clinic", "two weeks"), advice="Do not lift anything heavier than five kilograms for two weeks.",
    ),
    dict(
        id="P04", name="Odalys Brennmark", age=66, sex="woman", admit="2025-03-01", discharge="2025-03-05",
        complaint="three days of worsening wheeze and breathlessness",
        hpi=["She has been using her rescue inhaler every two hours with little relief.",
             "Her sputum turned green two days ago and she could not finish a sentence on arrival."],
        pmh=["chronic obstructive pulmonary disease", "osteoporosis"], home_meds=["tiotropium inhaler once daily", "albuterol inhaler as needed"],
        allergy=("codeine", "nausea and vomiting"), smoking="She smokes about ten cigarettes a day and has done so for forty years.",
        vitals=dict(temp="37.4 C", hr=108, bp="136/82", rr=26, spo2=86),
        exam="There is widespread wheeze and she is using her neck muscles to breathe.",
        labs=[("carbon dioxide on blood gas", "52 mmHg"), ("white blood cell count", "12.4 thousand per microliter")],
        imaging=("Chest X-ray", "hyperinflated lungs with no pneumonia"),
        dx="an acute exacerbation of COPD", treatment=("prednisone 40 mg daily and doxycycline", "by mouth, with nebulized albuterol and ipratropium every four hours"),
        oxygen="oxygen through a Venturi mask at 28%",
        day2=["She speaks in full sentences today and nebulizers were spaced to every six hours.",
              "She slept through the night for the first time this week."],
        day2_lab=("carbon dioxide on blood gas", "46 mmHg"),
        team=("the smoking cessation nurse", ["She agreed to start nicotine patches at 21 mg a day.",
                                             "She was given the number of the quit line and wants to set a quit date this month."]),
        course="Her breathing improved over four days on steroids, antibiotics and nebulizers.",
        discharge_meds=["prednisone 40 mg daily for two more days", "doxycycline 100 mg twice daily for three more days", "tiotropium inhaler once daily", "nicotine patch 21 mg daily"],
        followup=("the lung clinic", "two weeks"), advice="Use the rescue inhaler with a spacer and come back if you cannot speak in full sentences.",
    ),
    dict(
        id="P05", name="Henrietta Solvang", age=81, sex="woman", admit="2025-03-08", discharge="2025-03-14",
        complaint="a fall at home with left hip pain and inability to stand",
        hpi=["She tripped on a rug in the kitchen and landed on her left side.",
             "She did not hit her head or lose consciousness, and a neighbour found her about an hour later."],
        pmh=["osteoporosis", "high blood pressure", "mild memory loss"], home_meds=["amlodipine 5 mg daily", "calcium and vitamin D daily"],
        allergy=None, smoking="She has never smoked and drinks no alcohol.",
        vitals=dict(temp="36.6 C", hr=88, bp="142/80", rr=18, spo2=96),
        exam="The left leg is shortened and turned outward, and the hip is painful to any movement.",
        labs=[("hemoglobin", "11.9 g/dL"), ("creatinine", "0.9 mg/dL")],
        imaging=("X-ray of the left hip", "a displaced fracture of the femoral neck"),
        dx="a left femoral neck fracture", treatment=("a left hip hemiarthroplasty", "the day after admission, under spinal anesthesia"),
        oxygen=None,
        day2=["Surgery went as planned this morning and she is comfortable with a nerve block.",
              "She was a little confused in the evening but knew her name and where she was."],
        day2_lab=("hemoglobin", "9.8 g/dL"),
        team=("physical therapy", ["She stood with a walker and two helpers on the first day after surgery.",
                                   "By day four she walked 15 meters with a walker and one person standing by."]),
        course="She had a hip replacement on the second day and her evening confusion cleared by day three.",
        discharge_meds=["enoxaparin 40 mg injected daily for 28 days", "acetaminophen 1000 mg three times daily", "amlodipine 5 mg daily", "calcium and vitamin D daily"],
        followup=("the orthopedic clinic", "two weeks"), advice="She goes to a rehabilitation unit first and should not bend the hip past 90 degrees.",
    ),
    dict(
        id="P06", name="Anneliese Dragomir", age=19, sex="woman", admit="2025-03-17", discharge="2025-03-19",
        complaint="a day of vomiting, belly pain and deep fast breathing",
        hpi=["She had a stomach bug two days ago and stopped taking her insulin because she was not eating.",
             "Her roommate noticed she was drowsy and breathing heavily and brought her in."],
        pmh=["type 1 diabetes since age eleven"], home_meds=["insulin glargine 18 units at night", "insulin lispro with meals"],
        allergy=None, smoking="She does not smoke.",
        vitals=dict(temp="37.0 C", hr=118, bp="102/64", rr=28, spo2=98),
        exam="Her mouth is dry and her breath smells fruity.",
        labs=[("blood glucose", "486 mg/dL"), ("blood pH", "7.14"), ("bicarbonate", "9 mmol/L")],
        imaging=("Chest X-ray", "clear lungs"),
        dx="diabetic ketoacidosis", treatment=("an insulin infusion and saline", "by IV, with potassium added to the fluids"),
        oxygen=None,
        day2=["The anion gap closed after fourteen hours and she was switched back to insulin under the skin.",
              "She ate a full breakfast and has had no more vomiting."],
        day2_lab=("bicarbonate", "21 mmol/L"),
        team=("the diabetes educator", ["Reviewed sick day rules: never stop long-acting insulin, even when not eating.",
                                       "She was shown how to check ketones at home and when to call for help."]),
        course="Her acid levels returned to normal within a day and she restarted her usual insulin.",
        discharge_meds=["insulin glargine 18 units at night", "insulin lispro with meals", "ketone test strips"],
        followup=("the diabetes clinic", "one week"), advice="Check ketones whenever blood sugar is above 250 mg/dL or you feel sick.",
    ),
    dict(
        id="P07", name="Leopold Hartwick", age=63, sex="man", admit="2025-03-22", discharge="2025-03-25",
        complaint="a racing, irregular heartbeat and lightheadedness since the morning",
        hpi=["He felt his heart pounding while gardening and nearly fainted when he stood up.",
             "He has had shorter episodes before but never went to a doctor about them."],
        pmh=["high blood pressure", "sleep apnea"], home_meds=["losartan 50 mg daily"],
        allergy=("iodine contrast dye", "itching"), smoking="He does not smoke and drinks two beers most evenings.",
        vitals=dict(temp="36.9 C", hr=148, bp="108/70", rr=18, spo2=97),
        exam="The pulse is fast and irregularly irregular with no murmur.",
        labs=[("thyroid stimulating hormone", "2.1 mIU/L"), ("troponin", "below the detection limit"), ("potassium", "3.6 mmol/L")],
        imaging=("Electrocardiogram", "atrial fibrillation at 150 beats a minute with no ST changes"),
        dx="new atrial fibrillation with a fast heart rate", treatment=("diltiazem", "by IV, then by mouth"),
        oxygen=None,
        day2=["His heart rate settled to between 80 and 95 on diltiazem tablets.",
              "He remains in atrial fibrillation but no longer feels the palpitations."],
        day2_lab=("potassium", "4.2 mmol/L"),
        team=("cardiology", ["His stroke risk score is 2, so a blood thinner is recommended.",
                             "An echocardiogram shows a normal ejection fraction of 60% and a mildly enlarged left atrium."]),
        course="His heart rate was controlled with diltiazem and he was started on a blood thinner.",
        discharge_meds=["diltiazem extended release 180 mg daily", "apixaban 5 mg twice daily", "losartan 50 mg daily"],
        followup=("cardiology", "three weeks"), advice="Cut back on alcohol and do not skip doses of apixaban.",
    ),
    dict(
        id="P08", name="Rafferty Okonkwo-Bell", age=45, sex="man", admit="2025-03-28", discharge="2025-04-01",
        complaint="a red, hot, swollen right lower leg for three days",
        hpi=["It started at a scratch from a rose bush and the redness has spread up to the knee.",
             "He tried elevating the leg at home but developed a fever last night."],
        pmh=["obesity", "athlete's foot"], home_meds=["no regular medication"],
        allergy=("penicillin", "swelling of the lips"), smoking="He smokes cigars occasionally.",
        vitals=dict(temp="38.9 C", hr=102, bp="132/84", rr=18, spo2=98),
        exam="The right shin is red, warm and tender with a clear border, and there is no pus pocket.",
        labs=[("white blood cell count", "16.8 thousand per microliter"), ("C-reactive protein", "148 mg/L")],
        imaging=("Ultrasound of the right leg", "no blood clot and no fluid collection"),
        dx="cellulitis of the right lower leg", treatment=("vancomycin", "by IV, chosen because of his penicillin allergy"),
        oxygen=None,
        day2=["The redness has stopped spreading and has pulled back two centimeters from the pen line.",
              "His temperature has been normal since midnight."],
        day2_lab=("white blood cell count", "12.1 thousand per microliter"),
        team=("the wound care nurse", ["The skin between his toes is cracked from athlete's foot, which is the likely way in for the infection.",
                                      "Started clotrimazole cream to the feet twice daily."]),
        course="The infection responded to IV antibiotics and he was changed to tablets after three days.",
        discharge_meds=["doxycycline 100 mg twice daily for seven more days", "clotrimazole cream twice daily to the feet"],
        followup=("his primary care doctor", "one week"), advice="Keep the leg raised when sitting and come back if the redness spreads again.",
    ),
    dict(
        id="P09", name="Cornelius Vashti", age=55, sex="man", admit="2025-04-04", discharge="2025-04-08",
        complaint="black, tarry stools for two days and dizziness on standing",
        hpi=["He has taken ibuprofen three times a day for a month because of knee pain.",
             "He vomited once this morning and it looked like coffee grounds."],
        pmh=["osteoarthritis of the knees", "acid reflux"], home_meds=["ibuprofen 600 mg three times daily", "antacids as needed"],
        allergy=None, smoking="He smokes half a pack a day.",
        vitals=dict(temp="36.7 C", hr=112, bp="96/58", rr=18, spo2=98),
        exam="He is pale, and the upper abdomen is mildly tender without guarding.",
        labs=[("hemoglobin", "7.4 g/dL"), ("blood urea nitrogen", "38 mg/dL"), ("platelet count", "232 thousand per microliter")],
        imaging=("Upper endoscopy", "a 12 millimeter ulcer in the duodenum with a visible vessel, treated with two clips"),
        dx="an upper gastrointestinal bleed from a duodenal ulcer", treatment=("pantoprazole", "by IV infusion"),
        oxygen=None,
        day2=["He received two units of red blood cells and his blood pressure is now 118/70.",
              "There has been no further black stool since the endoscopy."],
        day2_lab=("hemoglobin", "9.1 g/dL"),
        team=("gastroenterology", ["A biopsy taken during the endoscopy is positive for Helicobacter pylori.",
                                  "Gastroenterology recommends two weeks of triple therapy and no more anti-inflammatory painkillers."]),
        course="The bleeding ulcer was clipped at endoscopy and his blood count stayed stable after a transfusion.",
        discharge_meds=["pantoprazole 40 mg twice daily", "amoxicillin 1000 mg twice daily for 14 days", "clarithromycin 500 mg twice daily for 14 days", "acetaminophen 650 mg as needed for knee pain"],
        followup=("gastroenterology", "six weeks"), advice="Stop ibuprofen for good and come back at once if stools turn black again.",
    ),
    dict(
        id="P10", name="Saoirse Almendarez", age=32, sex="woman", admit="2025-04-11", discharge="2025-04-13",
        complaint="two days of fever, right-sided back pain and burning when passing urine",
        hpi=["She had bladder symptoms for a week and did not seek care.",
             "Shaking chills started last night and she has been unable to keep fluids down."],
        pmh=["two previous bladder infections"], home_meds=["an oral contraceptive pill"],
        allergy=("ciprofloxacin", "tendon pain"), smoking="She does not smoke.",
        vitals=dict(temp="39.2 C", hr=110, bp="110/68", rr=18, spo2=99),
        exam="Tapping over the right kidney causes sharp pain.",
        labs=[("white blood cell count", "17.3 thousand per microliter"), ("urine test", "many white cells and positive nitrites"), ("pregnancy test", "negative")],
        imaging=("Ultrasound of the kidneys", "no blockage and no abscess"),
        dx="acute pyelonephritis of the right kidney", treatment=("ceftriaxone", "by IV once daily"),
        oxygen=None,
        day2=["Her fever broke this morning and she is drinking well.",
              "The urine culture grew E. coli that is sensitive to cephalosporins."],
        day2_lab=("white blood cell count", "11.0 thousand per microliter"),
        team=("the pharmacist", ["Confirmed that the planned tablets do not interact with her contraceptive pill.",
                                "Advised finishing the full course even if she feels well after a few days."]),
        course="Her fever settled within 36 hours on IV antibiotics and she was changed to tablets.",
        discharge_meds=["cefpodoxime 200 mg twice daily for ten more days", "an oral contraceptive pill"],
        followup=("her primary care doctor", "one week"), advice="Drink plenty of water and return if the fever or back pain comes back.",
    ),
    dict(
        id="P11", name="Wilhelmina Tassarel", age=69, sex="woman", admit="2025-04-16", discharge="2025-04-18",
        complaint="twenty minutes of slurred speech and weakness of the right hand that then went away",
        hpi=["Her husband noticed her words were jumbled at breakfast and that she dropped her cup.",
             "By the time the ambulance arrived she was back to normal."],
        pmh=["high cholesterol", "high blood pressure"], home_meds=["atorvastatin 20 mg daily", "hydrochlorothiazide 25 mg daily"],
        allergy=("aspirin at high doses", "stomach upset"), smoking="She stopped smoking at age fifty.",
        vitals=dict(temp="36.5 C", hr=76, bp="168/94", rr=16, spo2=97),
        exam="Speech, strength and sensation are normal on examination.",
        labs=[("LDL cholesterol", "142 mg/dL"), ("hemoglobin A1c", "5.8%"), ("blood glucose", "104 mg/dL")],
        imaging=("MRI of the brain", "no new stroke, with a 70% narrowing of the left carotid artery seen on the neck scan"),
        dx="a transient ischemic attack", treatment=("clopidogrel 75 mg daily", "by mouth, with a higher dose of atorvastatin"),
        oxygen=None,
        day2=["She had no further symptoms overnight on the heart monitor.",
              "The monitor showed a normal rhythm for 24 hours with no atrial fibrillation."],
        day2_lab=("blood glucose", "98 mg/dL"),
        team=("vascular surgery", ["Vascular surgery saw her about the narrowed left carotid artery.",
                                  "They plan a carotid endarterectomy within the next two weeks."]),
        course="Her symptoms did not return and tests pointed to a narrowed carotid artery as the cause.",
        discharge_meds=["clopidogrel 75 mg daily", "atorvastatin 80 mg daily", "hydrochlorothiazide 25 mg daily"],
        followup=("vascular surgery", "one week"), advice="Call emergency services at once for any new weakness, numbness or trouble speaking.",
    ),
    dict(
        id="P12", name="Thaddeus Yorgensen", age=28, sex="man", admit="2025-04-21", discharge="2025-04-23",
        complaint="a night of tight chest, wheeze and cough after cleaning a dusty attic",
        hpi=["He used his blue inhaler more than twelve times overnight without lasting relief.",
             "He ran out of his preventer inhaler about two months ago."],
        pmh=["asthma since childhood", "eczema"], home_meds=["albuterol inhaler as needed", "a budesonide inhaler that he had stopped"],
        allergy=("cats and dust mites", "wheezing"), smoking="He vapes a few times a week.",
        vitals=dict(temp="36.9 C", hr=116, bp="124/78", rr=28, spo2=90),
        exam="There is loud wheeze throughout both lungs and he speaks in short phrases.",
        labs=[("peak flow", "45% of his personal best"), ("eosinophil count", "0.6 thousand per microliter")],
        imaging=("Chest X-ray", "no collapsed lung and no pneumonia"),
        dx="a moderate to severe asthma attack", treatment=("prednisone 50 mg daily", "by mouth, with back-to-back albuterol nebulizers and one dose of IV magnesium"),
        oxygen="2 liters of oxygen by nasal cannula",
        day2=["Wheeze is much quieter and peak flow has risen to 72% of his best.",
              "Oxygen was stopped and he walked the ward without getting breathless."],
        day2_lab=("peak flow", "72% of his personal best"),
        team=("the asthma nurse", ["Checked his inhaler technique and gave him a spacer.",
                                  "Wrote an asthma action plan with green, yellow and red zones."]),
        course="He responded to steroids and nebulizers and was off oxygen within a day.",
        discharge_meds=["prednisone 50 mg daily for three more days", "budesonide-formoterol inhaler two puffs twice daily", "albuterol inhaler as needed"],
        followup=("the asthma clinic", "two weeks"), advice="Use the preventer inhaler every day, even when you feel well.",
    ),
]

UNANSWERABLE = [
    "What is the patient's blood type?",
    "Who is the patient's emergency contact?",
    "What is the patient's cholesterol level?",
    "Has the patient had a colonoscopy?",
    "What job does the patient do?",
    "Was the patient given a flu shot?",
    "What is the patient's height?",
    "Does the patient have a pacemaker?",
]


def pronoun(p, kind):
    table = {"woman": dict(sub="She", obj="her", pos="Her"), "man": dict(sub="He", obj="him", pos="His")}
    return table[p["sex"]][kind]


def build_notes(p, rng):
    """Four notes per patient. Each fact is written as one sentence, and the
    function remembers which sentence holds which fact so questions can be scored."""
    v = p["vitals"]
    sub, pos = pronoun(p, "sub"), pronoun(p, "pos")
    facts = {}

    def note(kind, title, date, sections):
        return dict(id=f"{p['id']}-{kind}", patient_id=p["id"], type=kind, title=title, date=date,
                    sections=[dict(heading=h, sentences=s) for h, s in sections])

    def remember(key, note_id, sentence):
        facts[key] = dict(note_id=note_id, sentence=sentence)
        return sentence

    adm = f"{p['id']}-admission"
    allergy = (f"Allergies: {p['allergy'][0]}, which caused {p['allergy'][1]}." if p["allergy"]
               else "Allergies: no known drug allergies.")
    lab_sentences = [f"{name[0].upper() + name[1:]} is {value}." for name, value in p["labs"]]
    oxygen = f" {sub} was placed on {p['oxygen']}." if p["oxygen"] else ""
    admission = note("admission", "Admission note", p["admit"], [
        ("Chief complaint and history", [
            remember("complaint", adm, f"{p['name']} is a {p['age']}-year-old {p['sex']} who came to the emergency department with {p['complaint']}."),
            *p["hpi"],
        ]),
        ("Past medical history", [remember("pmh", adm, f"Past medical history: {', '.join(p['pmh'])}.")]),
        ("Medications at home", [remember("home_meds", adm, f"Medicines at home: {', '.join(p['home_meds'])}.")]),
        ("Allergies", [remember("allergy", adm, allergy)]),
        ("Social history", [remember("smoking", adm, p["smoking"])]),
        ("Vital signs", [
            f"Temperature {v['temp']}, heart rate {v['hr']} beats a minute, blood pressure {v['bp']} mmHg, breathing rate {v['rr']} a minute.",
            remember("spo2", adm, f"Oxygen saturation is {v['spo2']}% on room air.{oxygen}"),
        ]),
        ("Physical exam", [p["exam"]]),
        ("Laboratory results", [remember("lab", adm, lab_sentences[0]), *lab_sentences[1:]]),
        ("Imaging", [remember("imaging", adm, f"{p['imaging'][0]} shows {p['imaging'][1]}.")]),
        ("Assessment", [remember("dx", adm, f"The working diagnosis is {p['dx']}.")]),
        ("Plan", [
            remember("treatment", adm, f"Started {p['treatment'][0]} {p['treatment'][1]}."),
            rng.choice(["Admit to the medical ward and recheck observations every four hours.",
                        "Admit for monitoring and repeat blood tests in the morning.",
                        "Admit under the medical team with regular observations."]),
        ]),
    ])

    prog = f"{p['id']}-progress"
    lab_name, lab_value = p["day2_lab"]
    progress = note("progress", "Progress note, day 2", p["admit"][:8] + f"{int(p['admit'][8:]) + 1:02d}", [
        ("Overnight events", p["day2"]),
        ("Laboratory results", [remember("day2_lab", prog, f"Repeat {lab_name} this morning is {lab_value}.")]),
        ("Plan", [rng.choice(["Continue the current treatment and review again tomorrow.",
                              "No change to the plan today.",
                              "Carry on with the same treatment and reassess in the morning."])]),
    ])

    team_name, team_lines = p["team"]
    team_id = f"{p['id']}-team"
    team = note("team", f"Note from {team_name}", p["admit"][:8] + f"{int(p['admit'][8:]) + 2:02d}", [
        ("Visit", [remember("team", team_id, team_lines[0]), remember("team2", team_id, team_lines[1])]),
    ])

    dis = f"{p['id']}-discharge"
    discharge = note("discharge", "Discharge summary", p["discharge"], [
        ("Final diagnosis", [remember("discharge_dx", dis, f"Final diagnosis: {p['dx']}.")]),
        ("Hospital course", [remember("course", dis, p["course"])]),
        ("Discharge medications", [remember("discharge_meds", dis, f"Medicines on discharge: {'; '.join(p['discharge_meds'])}.")]),
        ("Follow-up", [remember("followup", dis, f"Follow-up is booked with {p['followup'][0]} in {p['followup'][1]}.")]),
        ("Discharge instructions", [remember("advice", dis, p["advice"])]),
    ])
    return [admission, progress, team, discharge], facts


# Two wordings per fact: one close to the note, one a looser paraphrase.
QUESTION_FORMS = {
    "complaint": ["Why did the patient come to the hospital?", "What symptoms brought the patient in?"],
    "pmh": ["What is the patient's past medical history?", "Which long-term conditions does the patient have?"],
    "home_meds": ["What medicines was the patient taking at home?", "Which drugs did the patient use before being admitted?"],
    "allergy": ["Does the patient have any allergies?", "Is there anything the patient reacts badly to?"],
    "smoking": ["Does the patient smoke?", "What is the patient's tobacco use?"],
    "spo2": ["What was the oxygen saturation on arrival?", "How well oxygenated was the blood when the patient was first examined?"],
    "imaging": ["What did the imaging show?", "What was found on the scan or X-ray?"],
    "dx": ["What is the working diagnosis?", "What do the doctors think is wrong?"],
    "treatment": ["What treatment was started on admission?", "Which medicine did the team begin first?"],
    "day2_lab": ["What was the repeat blood test result on day 2?", "How did the lab value look the next morning?"],
    "discharge_meds": ["What medicines is the patient going home with?", "Which prescriptions were given at discharge?"],
    "followup": ["When is the follow-up appointment?", "Who will see the patient after leaving hospital, and how soon?"],
    "advice": ["What advice was given at discharge?", "What should the patient watch for at home?"],
}


def main():
    rng = random.Random(11)
    notes, questions = [], []
    patients = []
    for p in PATIENTS:
        built, facts = build_notes(p, rng)
        notes.extend(built)
        patients.append(dict(id=p["id"], name=p["name"], age=p["age"], sex=p["sex"], summary=f"{p['age']}-year-old {p['sex']}, {p['dx']}"))
        for key, forms in QUESTION_FORMS.items():
            for style, text in zip(("direct", "paraphrase"), forms):
                accepted = [facts[key]]
                if key == "dx":      # the discharge summary states the same diagnosis
                    accepted.append(facts["discharge_dx"])
                questions.append(dict(id=f"{p['id']}-{key}-{style}", patient_id=p["id"], question=text, style=style,
                                      answerable=True, answer=facts[key]["sentence"], note_id=facts[key]["note_id"], fact=key,
                                      accepted=[dict(note_id=a["note_id"], sentence=a["sentence"]) for a in accepted]))
        # One patient has a cholesterol result in the notes, so that question is answerable there.
        pool = [q for q in UNANSWERABLE if not (p["id"] == "P11" and "cholesterol" in q)]
        for text in rng.sample(pool, 3):
            questions.append(dict(id=f"{p['id']}-none-{len(questions)}", patient_id=p["id"], question=text, style="unanswerable",
                                  answerable=False, answer=None, note_id=None, fact=None, accepted=[]))

    here = Path(__file__).parent
    (here / "notes.json").write_text(json.dumps(dict(
        notice="Every patient and note in this file is invented for a software demo. Not for medical use.",
        patients=patients, notes=notes), indent=1) + "\n")
    (here / "questions.json").write_text(json.dumps(questions, indent=1) + "\n")
    words = sum(len(s.split()) for n in notes for sec in n["sections"] for s in sec["sentences"])
    answerable = sum(q["answerable"] for q in questions)
    print(f"{len(patients)} patients, {len(notes)} notes, {words:,} words, {len(questions)} questions "
          f"({answerable} answerable, {len(questions) - answerable} with no answer in the notes)")


if __name__ == "__main__":
    main()
