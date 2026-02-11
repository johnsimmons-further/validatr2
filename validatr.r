--
title: "ValidatR"
date: "2025-10-13"
output:
  html_document:
    toc: true
    toc_float: true
    theme: united
---

This report programmatically compares key dimensions between an Adobe Analytics (AA) report suite and a Customer Journey Analytics (CJA) data view. It fetches the top 10 values for specified dimensions from each platform, calculates the percentage difference, and exports the final comparison to an Excel or Google Sheets file.

***
## Setup: Load packages and authentication
### Packages 
```{r setup, include=FALSE}
#load packages
if (!require("pacman")) install.packages("pacman")
pacman::p_load(tidyverse, adobeanalyticsr, cjar, readxl, dplyr, openxlsx, googlesheets4, googledrive, gt, usethis)
```

### Authentication 
```{r}
#First time authenticating? Start here to set up you .Renviron file
## Un-comment out the line below
#edit_r_environ() #Opens .Renviron if it exists, else asks you to create one
## With .Renviron open add your credentials, save the file, then restart your session

#AA auth via adobeanalyticsr
aw_auth_with('oauth')
aw_auth()

#CJA auth via cjar
cja_auth_with('s2s')
cja_auth()

#Google sheets
#gs4_auth(email = params$google_account, scopes = "https://www.googleapis.com/auth/spreadsheets")

```

## Configuration: Define key variables to use in this script
### Before defining variables, you must first pull down all Report Suites in AA and Data Views in CJA
### then identify the ID for the Report Suite (rsid) and Data View (dvid) you want to compare. 
```{r}
#Adobe Company ID
## You just need to run these lines - no manual updates to variables is required
aaGetMe <- get_me()
coid <- aaGetMe[1,1]

#Adobe RSIDs
## Start by running the lines below 
## Then review the available rsids to find the one you need to use
## Once you've identified the correct rsid, update that var in the chunk below
aaRsids <- aw_get_reportsuites(company_id = coid) #(debug = T)
view(aaRsids)
stop("🛑 REVIEW THE AA RSIDs AND UPDATE THE `rsid` VARIABLE IN THE CHUNK BELOW 🛑")

#CJA DVIDs
## Start by running the lines below 
## Then review the available dvids to find the one you need to use
## Once you've identified the correct dvid, update that var in the chunk below
cjaDvids <- cja_get_dataviews()
view(cjaDvids)
stop("🛑 REVIEW THE CJA DVIDs AND UPDATE THE `dvid` VARIABLE IN THE CHUNK BELOW 🛑")
```

### With rsid and dvid identified, you can now delcare all variables
```{r}
#Data view and Report Suite IDs
rsid <- "redhatglobaldtm" # <--- SET YOUR AA REPORT SUITE ID
dvid <- "dv_631a427335eacb59a7a9d496" # <--- SET YOUR CJA DATAVIEW 

#Date range
dateStart <- as.POSIXct("2025-10-05", format = "%Y-%m-%d") # <--- UPDATE BASED ON AVAILABLE DATA BETWEEN SYSTEMS; YYYY-MM-DD 
dateEnd <- as.POSIXct("2025-10-11", format = "%Y-%m-%d") # <--- UPDATE BASED ON AVAILABLE DATA BETWEEN SYSTEMS; YYYY-MM-DD 

#Acceptable range of variance
maxVar <- 0.03 # <--- DEFAULTS TO 3%, BUT UPDATE AS NEEDED

#Client name
myClient <- "Testing" # <--- PLEASE PLEASE PLEASE do not forget to update this 

#Define colors
ftrNavy <- "#0f0f2a"
ftrBlue <- "#095fbf"
ftrTeal <- "#11cee9"
ftrGreen <- "#00f1a1"
ftrRed <- "#f63241"
ftrPink <- "#f2bdcd"
ftrWhite <- "#FFFFFF"

```

## Lookup Creation: Create list of metrics and dimensions across systems
### Note that this will require manual review before proceeding
### Metric and dimension mappings are stored in their own data frames
```{r}
#Pull down AA metrics and dimensions
## Dimensions
## --------------- START | MAY NEED TO UPDATE THIS! ---------------------------------- ##
aaRawDims <- aw_get_dimensions(rsid = rsid, company_id = coid)

aaDimList <- aaRawDims %>%
  select(c(id, name))

## Metrics
aaRawMets <- aw_get_metrics(rsid = rsid, company_id = coid)

aaMetList <- aaRawMets %>%
  select(c(id, name)) %>%
  filter(id != 'averagetimespentonpage') %>%
  filter(id != 'averagevisitdepth')
## --------------- END | MAY NEED TO UPDATE THIS! ---------------------------------- ##

#Pull down CJA metrics and dimensions
## Dimensions
cjaRawDims <- cja_get_dimensions(dataviewId = dvid)

cjaDimList <- cjaRawDims %>%
  select(c(id, name)) %>%
  mutate(aa_id = tolower(str_extract(id, "[^.]+$"))) # <-- UPDATE ONCE WE HAVE AA METRICS PULLED DOWN

## Metrics
cjaRawMets <- cja_get_metrics(dataviewId = dvid) 

cjaMetList <- cjaRawMets %>%
  select(c(id, name)) %>%
  mutate(aa_id = str_replace(id, ".value","")) %>% # <-- UPDATE ONCE WE HAVE AA METRICS PULLED DOWN 
  mutate(aa_id = str_replace(aa_id,"_experience.analytics.event[0-9]*to[0-9]*.",""))
  
#Combine metrics and dimensions
dimLookup <- merge(aaDimList, cjaDimList, by.x = 'id', by.y = 'aa_id') %>%
  rename(aa_id = id,      # <---update rename col references to match actual column names
         aa_name = name.x,
         cja_id = id.y,
         cja_name = name.y) %>%
  filter(!(aa_id %in% c('daterangehour','daterangeminute','daterangemonth','daterangequarter','daterangeweek','daterangeyear','domain','javascriptversion','useragent')))

metLookup <- merge(aaMetList, cjaMetList, by.x = 'id', by.y = 'aa_id') %>%
  rename(aa_id = id,      # <---update rename col references to match actual column names
         aa_name = name.x,
         cja_id = id.y,
         cja_name = name.y)

#Let users know to review look ups before proceeding
stop("🛑 REVIEW LOOKUP DATAFRAMES FOR ACCURACY BEFORE PROCEEDING WITH SCRIPT 🛑")
```

### If you need to update one or both look ups outside of R:
#### 1) Update the file(s) as needed in Google Sheets or Excel, maintaining the file's structure
#### 2) Once all updates are completed, save/export the files as a csv
#### 3) Uncomment out the code below, update the file path to upload your revised file, then run the chunk
```{r}
## dimLookup <- read.csv("C:YourPath/new_dim_lookup.csv") # <-- update to path for dimension look up 
## metLookup <- read.csv("C:YourPath/new_met_lookup.csv") # <-- update to path for metric look up
```

## Metric Compare: Pull down overall values for each shared metric across platforms
### Each system's output stored in it's own data frame
### Next we merge these each with the metric lookup table
### Finally, append columns that calculate the difference: [ CJA / AA] - 1
```{r}
#Pull AA metric values for date range
## Define an empty DF
aaMets <- data.frame(
  MET_NAME = character(0),
  AA_VAL = integer(0)
)

## Loop through AA metrics
## Store results in temp DF
## Append DF to aaMets
for (i in metLookup$aa_id) {
## --------------- START | MAY NEED TO UPDATE THIS! ---------------------------------- ##
  pullAaMets <- aw_freeform_table(
    company_id = coid,
    rsid = rsid,
    date_range = c(dateStart, dateEnd),
    dimensions = "daterangeyear",
    metrics = i
  )
  
  tempAa <- data.frame(
    MET_NAME = i,
    AA_VAL = pullAaMets[1,2]
  )
## --------------- END | MAY NEED TO UPDATE THIS! ---------------------------------- ##
  
  aaMets <- rbind(aaMets, tempAa)
}

#Pull CJA metric values for date range
## Define an empty DF
cjaMets <- data.frame(
  MET_NAME = character(0),
  CJA_VAL = integer(0)
)

## Loop through CJA metrics
## Store results in temp DF
## Append DF to cjaMets
for (i in metLookup$cja_id) {
  
  pullCjaMets <- cja_freeform_table(
    dataviewId = dvid,
    date_range = c(dateStart, dateEnd),
    dimensions = "daterangeyear",
    metrics = i
  )

  tempCja <- data.frame(
    MET_NAME = i,
    CJA_VAL = pullCjaMets[1,2]
  )
  
  cjaMets <- rbind(cjaMets, tempCja)
}

#Combine metrics and calculate deltas
## --------------- START | MAY NEED TO UPDATE THIS! ---------------------------------- ##
metValidation <- merge(metLookup, aaMets, by.x = "aa_id", by.y = "MET_NAME") %>%
  merge(., cjaMets, by.x = "cja_id", by.y = "MET_NAME") %>%
  mutate(delta = round( (CJA_VAL / AA_VAL)-1, 3 ),
         flag = ifelse(abs(delta) >= 0.03, 1, 0)) %>%
  arrange(desc(delta)) %>%
  rename(aa_value = AA_VAL,
         cja_value = CJA_VAL) %>% 
  rename(`AA Event ID` = aa_id,
         `CJA Schema Path` = cja_id,
         `AA Event Name` = aa_name,
         `CJA Event Name` = cja_name,
         `AA Value` = aa_value,
         `CJA Value` = cja_value,
         Delta = delta,
         `Exceeded Threshold` = flag
         )

metValidation <- metValidation[,c(2,3,1,4,5,6,7,8)]

## Rename look up table
metLookup <- metLookup %>% 
  rename(`AA Event ID` = aa_id,
         `CJA Schema Path` = cja_id,
         `AA Event Name` = aa_name,
         `CJA Event Name` = cja_name
         )
## --------------- END | MAY NEED TO UPDATE THIS! ---------------------------------- ##
```


## Dimension Compare: Pull down top 10 values by People/Unique Visitors and Events/Instances for each shared dimension
### Each system's output stored in it's own data frame
### Next we merge these each with the metric lookup table
### Finally, append columns that calculate the difference: [CJA / AA] - 1
```{r}
#Pull top 10 AA values for each dim for date range
## Define an empty DF
aaDims <- data.frame(
  DIM_NAME = character(0),
  DIM_VAL = character(0),
  AA_PEOPLE = integer(0),
  AA_EVENTS = integer(0)
)

## Loop through AA dims list to top 10 values
## Store results in temp DF
## Append DF to aaDims
for (i in dimLookup$aa_id) {
## --------------- START | MAY NEED TO UPDATE THIS! ---------------------------------- ##
  #print(i) #for debugging
  tempAaDim <- aw_freeform_table(
        company_id = coid,
        rsid = rsid,
        date_range = c(dateStart, dateEnd),
        dimensions = i,
        metrics = c("visitors", "occurrences"),
        top = 10,
        metricSort = "desc",
        include_unspecified = F,
      ) %>% 
      mutate(dim = i) %>%
      rename(DIM_NAME = 4,
             DIM_VAL = 1,
             AA_PEOPLE = visitors,
             AA_EVENTS = occurrences)%>%
      mutate(DIM_VAL = as.character(DIM_VAL))
    
    tempAaDim <- tempAaDim[,c(4,1,2,3)]
## --------------- START | MAY NEED TO UPDATE THIS! ---------------------------------- ##
    
    aaDims <- rbind(aaDims, tempAaDim)
}

#Pull top 10 CJA values for each dim for date range
## Define an empty DF
cjaDims <- data.frame(
  DIM_NAME = character(0),
  DIM_VAL = character(0),
  CJA_PEOPLE = integer(0),
  CJA_EVENTS = integer(0)
)

## Loop through CJA dims list to top 10 values
## Store results in temp DF
## Append DF to cjaDims
for (i in dimLookup$cja_id) {
    
  tempCjaDim <- cja_freeform_table(
      dataviewId = dvid,
      date_range = c(dateStart, dateEnd),
      dimensions = i,
      metrics = c("visitors", "occurrences"),
      top = c(15),
      metricSort = "desc",
      include_unspecified = F,
    ) %>% 
    mutate(dim = i) %>%
    rename(DIM_NAME = 4,
           DIM_VAL = 1,
           CJA_PEOPLE = visitors,
           CJA_EVENTS = occurrences) %>%
    mutate(DIM_VAL = as.character(DIM_VAL))
  
  tempCjaDim <- tempCjaDim[,c(4,1,2,3)]
    
  cjaDims <- rbind(cjaDims, tempCjaDim)
}

  #Create key to match based on AA DIM_NAME and AA DIM_VAL
## --------------- START | MAY NEED TO UPDATE THIS! ---------------------------------- ##
cjaDims <- cjaDims %>%
  mutate(temp_key = paste0(tolower(str_extract(DIM_NAME, "[^.]+$")), 
                           #tolower(str_extract(DIM_VAL, "[^.]+$"))))
                           tolower(DIM_VAL)))
## --------------- END | MAY NEED TO UPDATE THIS! ---------------------------------- ##

#Combine dimension data and calculate deltas
## Note that this assumes collected values will be identically structured
## E.g., Country = United States will NOT be Country = USA in CJA
## We can look at addressing common instances of this in future phases
## --------------- START | MAY NEED TO UPDATE THIS! ---------------------------------- ##
dimValidation <- merge(dimLookup, aaDims, by.x = "aa_id", 
                       by.y = "DIM_NAME") %>%
  mutate(temp_key = tolower(paste0(.$aa_id, .$DIM_VAL))) %>%
  merge(., cjaDims, by = "temp_key", all.x=T) %>%
  select(-c(DIM_NAME, DIM_VAL.y)) %>%
  mutate(people_delta = round( (CJA_PEOPLE / AA_PEOPLE)-1, 3 ),
         events_delta = round( (CJA_EVENTS / AA_EVENTS)-1, 3 ),
         flag = ifelse(abs(events_delta) >= 0.03, 1, 0),
         people_flag = ifelse(abs(people_delta) >= 0.03, 1, 0)) %>%
  arrange(desc(events_delta) )%>%
  rename(`AA Dimension ID` = aa_id,
         `CJA Schema Path` = cja_id,
         `AA Dimension Name` = aa_name,
         `CJA Dimension Name` = cja_name,
         `AA Unique Visitors` = AA_PEOPLE,
         `CJA People` = CJA_PEOPLE,
         `People Delta` = people_delta,
         `Exceeded Events Threshold` = flag,
         `AA Instances` = AA_EVENTS,
         `CJA Events` = CJA_EVENTS,
         `Events Delta` = events_delta,
         `Dimension Value` = DIM_VAL.x,
         `Exceeded People Threshold` = people_flag
         ) %>%
  select(-temp_key)

dimValidation <- dimValidation[,c(1,2,3,4,5,6,8,10,7,9,11,12,13)]

## --------------- END | MAY NEED TO UPDATE THIS! ---------------------------------- ##
```
### Un-renaming (if needed for debugging)
```{r}
dimLookup <- dimLookup %>% 
    rename(aa_id = `AA Dimension ID`,
           cja_id = `CJA Schema Path`,
           aa_name = `AA Dimension Name`,
           cja_name = `CJA Dimension Name`
    )
```



## File cleanup
```{r}
## --------------- START | MAY NEED TO UPDATE THIS! ---------------------------------- ##
## Rename look up table
dimLookup <- dimLookup %>% 
  rename(`AA Dimension ID` = aa_id,
         `CJA Schema Path` = cja_id,
         `AA Dimension Name` = aa_name,
         `CJA Dimension Name` = cja_name
         )

rm(aaDimList, aaDims, aaDummy, aaMetList, aaMets, cjaDimList, cjaDims, cjaDummy, cjaMetList, 
   cjaMets, tempAa, tempAaDim, tempCja, tempCjaDim, pullMets)
## --------------- END | MAY NEED TO UPDATE THIS! ---------------------------------- ##
```

## Create Deliverable: Generate the final Excel or Google Sheets file to review & share with client
### Overview info - used in both Google Sheets and Excel approaches
```{r}
## Create overview data
Overview <- tibble(Overview = c(paste0(myClient, ": Data Validation"),
                    paste("Script completed at:", lubridate::with_tz(Sys.time(), tzone = 'EST')),
                    paste0("AA Report Suite: ", rsid),
                    paste0("CJA Date View: ", dvid)
                    )
)
```

### Google Sheets 
#### NEEDS UPDATING!!! 
```{r}
#Google sheets approach
## Create a new Google Sheet
gs <- gs4_create(name = paste0(myClient, ": Data Validation"), sheets = "Overview")

## Populate the Overview tab with an overview
Overview %>% sheet_write(gs, sheet = "Overview")
range_autofit(gs, sheet = "Overview", range = "A:A")

## Write the metric look-up to the workbook
metLookup %>% 
  sheet_write(gs, sheet = "Metric Mapping")

## Write the metric validation to the workbook
metValidation %>%
  sheet_write(gs, sheet = "Metric Validation")

## Write the dimension look-up to the workbook
dimLookup %>% 
  sheet_write(gs, sheet = "Dimension Mapping")

## Write the dimension validation to the workbook
dimValidation %>% 
  #select(-temp_key) %>%
  sheet_write(gs, sheet = "Dimension Validation")

stop("DELIVERABLE READY 😎 - CHECK GOOGLE SHEETS FOR YOUR FILE 🔎")
```

### Excel
```{r}
#Excel approach
aaMets <- data.frame(
  MET_NAME = character(0),
  AA_VAL = integer(0)
)

## Create a workbook 
wb <- createWorkbook()

## Add worksheets
addWorksheet(wb, "Overview")
addWorksheet(wb, "Metric Mapping")
addWorksheet(wb, "Metric Validation")
addWorksheet(wb, "Dimension Mapping")
addWorksheet(wb, "Dimension Validation")

## Write data to worksheets
writeData(wb, "Overview", Overview)
writeData(wb, "Metric Mapping", metLookup)
writeData(wb, "Metric Validation", metValidation)
writeData(wb, "Dimension Mapping", dimLookup)
writeData(wb, "Dimension Validation", dimValidation)

## Define styles
options("openxlsx.fontName" = "Barlow") #default to Further font
percentStyle <- createStyle(numFmt = "0.0%") #percentages
headerStyle <- createStyle(bgFill = ftrNavy, fontColour = ftrGreen, textDecoration = "bold") #headers
hlStyle <- createStyle(bgFill = ftrRed, fontColour = ftrWhite, textDecoration = "bold") #conditional formatting

## Apply styles
### Percentages
addStyle(wb, "Metric Validation", style = percentStyle, 
         rows = 2:(nrow(metValidation) + 1), cols = 7, 
         gridExpand = TRUE)

addStyle(wb, "Dimension Validation", style = percentStyle, 
         rows = 2:(nrow(dimValidation) + 1), cols = c(8,11), 
         gridExpand = TRUE)

### Headers
addStyle(wb, "Overview", style = headerStyle, rows = 1, cols = 1)
addStyle(wb, "Metric Mapping", style = headerStyle, rows = 1, cols = 1:ncol(metLookup))
addStyle(wb, "Metric Validation", style = headerStyle, rows = 1, cols = 1:ncol(metValidation))
addStyle(wb, "Dimension Mapping", style = headerStyle, rows = 1, cols = 1:ncol(dimLookup))
addStyle(wb, "Dimension Validation", style = headerStyle, rows = 1, cols = 1:ncol(dimValidation))

### Conditional Formatting
conditionalFormatting(wb, "Metric Validation", style = hlStyle, rows = 2:(nrow(metValidation)+1), 
                  cols = 8, rule = "H2 > 0")

conditionalFormatting(wb, "Dimension Validation", style = hlStyle, rows = 2:(nrow(dimValidation)+1), 
                  cols = 12, rule = "L2 > 0")

### Auto-fit column width
setColWidths(wb, "Overview", cols = 1:1, widths = "auto")
setColWidths(wb, "Metric Mapping", cols = 1:ncol(metLookup), widths = "auto")
setColWidths(wb, "Metric Validation", cols = 1:ncol(metValidation), widths = "auto")
setColWidths(wb, "Dimension Mapping", cols = 1:ncol(dimLookup), widths = "auto")
setColWidths(wb, "Dimension Validation", cols = 1:ncol(dimValidation), widths = "auto")

## Save the workbook
saveWorkbook(wb, paste0("./", myClient, Sys.Date(),".xlsx"), overwrite = TRUE)

stop("DELIVERABLE READY 😎 - CHECK THE `Files` TAB ON THE LOWER RIGHT PANE FOR YOUR FILE ➡️")
```
